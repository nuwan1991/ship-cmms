/**
 * Daily crew attendance. The in-charge of a workshop marks each of its people once a day; officers see the same figures
 * rolled up to the section and the department. Leave, sick, course and duty periods already in the personnel register
 * are offered as the day's mark, so only the exceptions need changing.
 */
import { z } from 'zod';
import { AppError } from '../../platform/errors.js';
import { createRecord, updateRecord, type Row } from '../../platform/records.js';
import { authorize, type Actor } from './actor.js';
import { daysBetween, todayLocal } from './common.js';
import { perm } from './permissions.js';
import { unitAndDescendants, unitTree } from './queries.js';
import { parse } from './schemas.js';
import { visibility } from './scope.js';
import { commandScope } from './service.js';
import { getSetting, setSetting } from './supply.js';

const A = 'ofc_attendance';
export const ATTENDANCE_STATUSES = ['present', 'late', 'leave', 'sick', 'duty', 'course', 'absent', 'off'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];
/** Counted as "at work" for the attendance percentage. */
export const AT_WORK: readonly AttendanceStatus[] = ['present', 'late'];
/** A duty period in the personnel register suggests the day's mark. */
const FROM_DUTY: Record<string, AttendanceStatus> = { on_leave: 'leave', sick: 'sick', course: 'course', temporary_duty: 'duty' };
const MAX_RANGE_DAYS = 366;

const LocalDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'use YYYY-MM-DD');
export const SheetQuery = z.strictObject({ commandId: z.uuid(), unitId: z.uuid(), date: LocalDate.optional() });
export const MarkInput = z.strictObject({
  commandId: z.uuid(), date: LocalDate,
  entries: z.array(z.strictObject({ personId: z.uuid(), status: z.enum(ATTENDANCE_STATUSES), remarks: z.string().trim().max(300).nullable().optional() })).min(1).max(500),
});
/** Personnel categories for the summary. Each rank is put in one by the office's rank list (an office setting). */
export const PERSON_CATEGORIES = ['senior_officer', 'officer', 'senior_sailor', 'junior_sailor', 'unclassified'] as const;
export type PersonCategory = (typeof PERSON_CATEGORIES)[number];
export const SummaryQuery = z.strictObject({
  commandId: z.uuid(), from: LocalDate.optional(), to: LocalDate.optional(), date: LocalDate.optional(),
  /** Only this category of people; omitted = everyone. */
  category: z.enum(PERSON_CATEGORIES).optional(),
});

export interface RankEntry { rank: string; category: Exclude<PersonCategory, 'unclassified'> }
/**
 * The starting rank list: Commander and above are senior officers, other commissioned ranks officers, Petty Officer and
 * above senior sailors, leading rates and below junior sailors. Artificer rates are left out on purpose (unclassified)
 * until the office decides where they belong.
 */
export const DEFAULT_RANKS: readonly RankEntry[] = [
  ...['ADM', 'VADM', 'RADM', 'CDRE', 'CAPT', 'CDR'].map((rank) => ({ rank, category: 'senior_officer' as const })),
  ...['LCDR', 'LT', 'SLT', 'ASLT', 'MID'].map((rank) => ({ rank, category: 'officer' as const })),
  ...['MCPO', 'FCPO', 'CPO', 'PO'].map((rank) => ({ rank, category: 'senior_sailor' as const })),
  ...['LS', 'LREM', 'LEM', 'LME', 'LTA', 'LWTR', 'LSTD', 'LCK', 'AB', 'OS', 'REM', 'EM', 'ME', 'TA', 'WTR', 'STD', 'CK', 'SEA', 'RECRUIT'].map((rank) => ({ rank, category: 'junior_sailor' as const })),
];
const RANK_KEY = 'rank_categories';
/** "LCDR (L)" -> "LCDR", "a/ cpo (rl)" -> "CPO", "REA  II" -> "REA II". */
export const normalizeRank = (rank: string | null | undefined): string =>
  String(rank ?? '').toUpperCase().replace(/\(.*?\)/g, ' ').replace(/^A\//, '').replace(/[^A-Z0-9/ ]/g, ' ').replace(/\s+/g, ' ').trim();

/** The category of a rank: an exact entry ("REA II") first, then the rank without its grade ("REA"); otherwise unclassified. */
export function rankCategory(rank: string | null | undefined, list: readonly RankEntry[] = DEFAULT_RANKS): PersonCategory {
  const r = normalizeRank(rank);
  if (!r) return 'unclassified';
  const map = new Map(list.map((e) => [normalizeRank(e.rank), e.category]));
  return map.get(r) ?? map.get(r.split(' ')[0]!) ?? 'unclassified';
}

export const RankList = z.strictObject({
  ranks: z.array(z.strictObject({ rank: z.string().trim().min(1).max(40), category: z.enum(['senior_officer', 'officer', 'senior_sailor', 'junior_sailor']) })).max(300),
});
export const rankList = (a: Actor, commandId: string): RankEntry[] => getSetting(a, commandId, RANK_KEY, [...DEFAULT_RANKS]);
/** The rank list and the ranks in the personnel register it does not cover yet. */
export function rankSettings(a: Actor, commandId: string) {
  authorize(a, perm('attendance', 'view'), commandScope(commandId));
  const list = rankList(a, commandId);
  const used = a.wctx.db.prepare(`SELECT p.rank, COUNT(*) AS n FROM ofc_person p WHERE ${activeStaffSql} GROUP BY p.rank`).all(commandId) as Array<{ rank: string | null; n: number }>;
  const unclassified = new Map<string, number>();
  for (const u of used) if (rankCategory(u.rank, list) === 'unclassified') { const k = normalizeRank(u.rank) || '(no rank)'; unclassified.set(k, (unclassified.get(k) ?? 0) + u.n); }
  return { ranks: list, unclassified: [...unclassified].map(([rank, people]) => ({ rank, people })).sort((x, y) => x.rank.localeCompare(y.rank)) };
}
export function setRankList(a: Actor, commandId: string, input: unknown) {
  const v = parse(RankList, input);
  const seen = new Set<string>();
  const ranks = v.ranks.map((e) => ({ rank: normalizeRank(e.rank), category: e.category }));
  for (const e of ranks) {
    if (!e.rank) throw new AppError('VALIDATION_FAILED', 'A rank is empty');
    if (seen.has(e.rank)) throw new AppError('VALIDATION_FAILED', `Rank ${e.rank} appears twice`);
    seen.add(e.rank);
  }
  setSetting(a, commandId, RANK_KEY, ranks);
  return rankSettings(a, commandId);
}

/** Units the user may work with: everything with ofc.scope.all, otherwise their own unit, the units they lead, and below. */
function visibleUnits(a: Actor, commandId: string): Set<string> | null {
  const v = visibility(a, commandId);
  return v.all ? null : new Set(v.units);
}
function assertUnit(a: Actor, commandId: string, unitId: string): Row {
  const u = a.wctx.db.prepare('SELECT * FROM ofc_org_unit WHERE id = ? AND command_id = ? AND deleted_at IS NULL').get(unitId, commandId) as Row | undefined;
  if (!u) throw new AppError('NOT_FOUND', 'Unit not found in this office');
  const vis = visibleUnits(a, commandId);
  if (vis && !vis.has(unitId)) throw new AppError('FORBIDDEN', 'This unit belongs to another section or workshop');
  return u;
}
const activeStaffSql = "p.command_id = ? AND p.deleted_at IS NULL AND p.status = 'active' AND p.duty_status <> 'transferred'";

/** The day's sheet for a unit and the units under it: each person with their mark, or the suggested mark when not yet marked. */
export function attendanceSheet(a: Actor, input: unknown) {
  const q = parse(SheetQuery, input);
  authorize(a, perm('attendance', 'view'), commandScope(q.commandId));
  const unit = assertUnit(a, q.commandId, q.unitId);
  const date = q.date ?? todayLocal();
  const db = a.wctx.db;
  const units = unitAndDescendants(db, q.unitId);
  const paths = new Map(unitTree(db, q.commandId, true).map((u) => [u.id as string, u.path as string]));
  const people = db.prepare(
    `SELECT p.id, p.rank, p.name, p.service_no, p.unit_id, a.id AS att_id, a.version AS att_version, a.status, a.remarks, a.marked_by_name, a.updated_at AS marked_at,
            (SELECT d.duty_status FROM ofc_duty_period d WHERE d.person_id = p.id AND d.deleted_at IS NULL AND d.date_from <= ? AND (d.date_to IS NULL OR d.date_to >= ?) ORDER BY d.date_from DESC LIMIT 1) AS duty
       FROM ofc_person p LEFT JOIN ${A} a ON a.person_id = p.id AND a.att_date = ? AND a.deleted_at IS NULL
      WHERE ${activeStaffSql} AND p.unit_id IN (${units.map(() => '?').join(',')})
      ORDER BY p.unit_id, p.name`,
  ).all(date, date, date, q.commandId, ...units) as Row[];
  let canRecord = true;
  try { authorize(a, perm('attendance', 'record'), commandScope(q.commandId)); } catch { canRecord = false; }
  return {
    date, unit: { id: unit.id, code: unit.code, name: unit.name }, canRecord, future: date > todayLocal(),
    rows: people.map((p) => ({
      personId: p.id, rank: p.rank, name: p.name, serviceNo: p.service_no, unitId: p.unit_id, unitPath: paths.get(p.unit_id as string) ?? null,
      status: p.status ?? null, remarks: p.remarks ?? null, markedBy: p.marked_by_name ?? null, markedAt: p.marked_at ?? null,
      suggested: (p.status as string | null) ?? FROM_DUTY[p.duty as string] ?? 'present',
    })),
  };
}

/** Save the marks for one day (new or corrected). Each person must be active and in a unit the user may see. */
export function markAttendance(a: Actor, input: unknown) {
  const v = parse(MarkInput, input);
  authorize(a, perm('attendance', 'record'), commandScope(v.commandId));
  if (v.date > todayLocal()) throw new AppError('VALIDATION_FAILED', 'Attendance cannot be marked for a future date');
  if (new Set(v.entries.map((e) => e.personId)).size !== v.entries.length) throw new AppError('VALIDATION_FAILED', 'A person appears twice');
  const db = a.wctx.db;
  const vis = visibleUnits(a, v.commandId);
  const by = a.principal.displayName ?? null;
  let created = 0, changed = 0;
  db.transaction(() => {
    for (const e of v.entries) {
      const p = db.prepare(`SELECT p.id, p.unit_id, p.name FROM ofc_person p WHERE p.id = ? AND ${activeStaffSql}`).get(e.personId, v.commandId) as Row | undefined;
      if (!p) throw new AppError('VALIDATION_FAILED', 'Person not found or not active in this office');
      if (vis && !(p.unit_id && vis.has(p.unit_id as string))) throw new AppError('FORBIDDEN', `${String(p.name)} belongs to another section or workshop`);
      const cur = db.prepare(`SELECT * FROM ${A} WHERE person_id = ? AND att_date = ? AND deleted_at IS NULL`).get(e.personId, v.date) as Row | undefined;
      const remarks = e.remarks ?? null;
      if (!cur) {
        createRecord(a.wctx, 'ofc.attendance', { home_scope_id: v.commandId, command_id: v.commandId, person_id: e.personId, unit_id: p.unit_id ?? null, att_date: v.date, status: e.status, remarks, marked_by_name: by });
        created++;
      } else if (cur.status !== e.status || (cur.remarks ?? null) !== remarks) {
        updateRecord(a.wctx, 'ofc.attendance', cur.id as string, cur.version as number, { status: e.status, remarks, marked_by_name: by });
        changed++;
      }
    }
  })();
  return { date: v.date, created, changed, unchanged: v.entries.length - created - changed };
}

type Counts = Record<AttendanceStatus, number> & { strength: number; marked: number; notMarked: number; atWork: number };
const emptyCounts = (): Counts => ({ ...(Object.fromEntries(ATTENDANCE_STATUSES.map((s) => [s, 0])) as Record<AttendanceStatus, number>), strength: 0, marked: 0, notMarked: 0, atWork: 0 });
const addInto = (to: Counts, from: Counts) => { for (const k of Object.keys(to) as Array<keyof Counts>) to[k] += from[k]; };

/**
 * Attendance by unit for one day or a period, each unit with its own people and the total of everything under it,
 * so a workshop rolls up into its section and the section into its department. Over a period the figures are man-days.
 */
export function attendanceSummary(a: Actor, input: unknown) {
  const q = parse(SummaryQuery, input);
  authorize(a, perm('attendance', 'view'), commandScope(q.commandId));
  const from = q.from ?? q.date ?? todayLocal();
  const to = q.to ?? q.date ?? from;
  if (to < from) throw new AppError('VALIDATION_FAILED', 'The end date is before the start date');
  const days = daysBetween(from, to) + 1;
  if (days > MAX_RANGE_DAYS) throw new AppError('VALIDATION_FAILED', `Choose at most ${MAX_RANGE_DAYS} days`);
  const db = a.wctx.db;
  const tree = unitTree(db, q.commandId);
  const staff = db.prepare(`SELECT p.id, p.unit_id, p.rank FROM ofc_person p WHERE ${activeStaffSql}`).all(q.commandId) as Array<{ id: string; unit_id: string | null; rank: string | null }>;
  const marks = db.prepare(
    `SELECT a.unit_id, a.status, a.person_id, p.rank FROM ${A} a LEFT JOIN ofc_person p ON p.id = a.person_id
      WHERE a.command_id = ? AND a.deleted_at IS NULL AND a.att_date BETWEEN ? AND ?`,
  ).all(q.commandId, from, to) as Array<{ unit_id: string | null; status: AttendanceStatus; person_id: string; rank: string | null }>;
  const kids = new Map<string, string[]>();
  for (const u of tree) if (u.parent_id) kids.set(u.parent_id as string, [...(kids.get(u.parent_id as string) ?? []), u.id as string]);
  const vis = visibleUnits(a, q.commandId);
  const ranks = rankList(a, q.commandId);

  /** Own and rolled-up figures per unit for the people a category filter lets through. */
  const tally = (only: PersonCategory | undefined) => {
    const keep = (rank: string | null) => !only || rankCategory(rank, ranks) === only;
    const own = new Map<string, Counts>(tree.map((u) => [u.id as string, emptyCounts()]));
    const activeUnit = new Map<string, string | null>();
    for (const p of staff) {
      if (!keep(p.rank)) continue;
      activeUnit.set(p.id, p.unit_id);
      const c = p.unit_id ? own.get(p.unit_id) : undefined;
      if (c) c.strength += 1;
    }
    for (const m of marks) {
      if (!keep(m.rank)) continue;
      const c = m.unit_id ? own.get(m.unit_id) : undefined;
      if (c) {
        c[m.status] += 1;
        c.marked += 1;
        if (AT_WORK.includes(m.status)) c.atWork += 1;
      }
      // Not marked: today's people of the unit, for each day of the period, without a mark that day.
      const pu = activeUnit.get(m.person_id);
      const pc = pu ? own.get(pu) : undefined;
      if (pc) pc.notMarked -= 1;
    }
    for (const c of own.values()) c.notMarked = Math.max(0, c.notMarked + c.strength * days);
    const total = new Map<string, Counts>();
    const sum = (id: string): Counts => {
      const hit = total.get(id);
      if (hit) return hit;
      const t = emptyCounts();
      addInto(t, own.get(id) ?? emptyCounts());
      for (const k of kids.get(id) ?? []) addInto(t, sum(k));
      total.set(id, t);
      return t;
    };
    // Everything the user may see: the whole office, or the top-most of their visible units.
    const seen = emptyCounts();
    for (const u of tree) {
      const id = u.id as string, parent = (u.parent_id as string | null) ?? null;
      const top = vis ? vis.has(id) && !(parent && vis.has(parent)) : !parent || !own.has(parent);
      if (top) addInto(seen, sum(id));
    }
    return { own, sum, seen };
  };

  const main = tally(q.category);
  return {
    from, to, days, statuses: ATTENDANCE_STATUSES, atWork: AT_WORK, category: q.category ?? null,
    units: tree.filter((u) => !vis || vis.has(u.id as string)).map((u) => ({
      id: u.id, code: u.code, name: u.name, level: u.level, depth: u.depth, path: u.path, parentId: u.parent_id ?? null,
      own: main.own.get(u.id as string), total: main.sum(u.id as string),
    })),
    office: vis ? null : main.seen,
    /** Each personnel category (by rank) across everything the user may see. */
    byCategory: Object.fromEntries(PERSON_CATEGORIES.map((c) => [c, tally(c).seen])) as Record<PersonCategory, Counts>,
  };
}
