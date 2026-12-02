/**
 * Equipment summary by classification (e.g. Surface search radar > FAR 2127): for one level of the classification tree, each
 * sub-category with how much equipment it holds in every status and its open defects, plus the equipment itself.
 * Reads only published views: ast_v_classification, ast_v_asset_overview, wrk_v_defect_overview, org_v_ship_current_command.
 */
import type { AppContext } from '../../platform/app-context.js';
import { AppError } from '../../platform/errors.js';
import { localFreshness } from './freshness.js';

type Row = Record<string, unknown>;

/** Equipment statuses in display order; `not_recorded` is equipment with no status yet. */
export const EQUIPMENT_STATUSES = ['in_service', 'under_repair', 'out_of_service', 'in_store', 'condemned', 'not_recorded'] as const;
export type EquipmentStatus = (typeof EQUIPMENT_STATUSES)[number];
export type StatusCounts = Record<EquipmentStatus, number> & { total: number; openDefects: number };

export interface EquipmentSummaryQuery { classificationId?: string | undefined; commandId?: string | undefined; shipId?: string | undefined; status?: EquipmentStatus | undefined }

interface ClassNode { id: string; code: string; name: string; parentId: string | null }

const zero = (): StatusCounts => ({ in_service: 0, under_repair: 0, out_of_service: 0, in_store: 0, condemned: 0, not_recorded: 0, total: 0, openDefects: 0 });

export function equipmentSummary(ctx: AppContext, q: EquipmentSummaryQuery = {}): Record<string, unknown> {
  const db = ctx.db;
  const classes = new Map<string, ClassNode>(
    (db.prepare("SELECT classification_id, code, name, parent_id FROM ast_v_classification WHERE kind = 'equipment'").all() as Row[])
      .map((r) => [String(r.classification_id), { id: String(r.classification_id), code: String(r.code), name: String(r.name), parentId: (r.parent_id as string | null) ?? null }]),
  );
  const node = q.classificationId ? classes.get(q.classificationId) : undefined;
  if (q.classificationId && !node) throw new AppError('NOT_FOUND', 'No such equipment category');

  // Path from the top of the tree to every class (guarding against a cycle in bad data).
  const pathOf = (id: string): ClassNode[] => {
    const out: ClassNode[] = [];
    const seen = new Set<string>();
    for (let c = classes.get(id); c && !seen.has(c.id); c = c.parentId ? classes.get(c.parentId) : undefined) { seen.add(c.id); out.unshift(c); }
    return out;
  };
  const children = [...classes.values()].filter((c) => c.parentId === (node?.id ?? null) || (!node && c.parentId !== null && !classes.has(c.parentId)));
  const childOf = new Map(children.map((c) => [c.id, c]));

  const where: string[] = [];
  const p: unknown[] = [];
  if (q.shipId) { where.push('COALESCE(a.ship_id, a.home_ship_id) = ?'); p.push(q.shipId); }
  if (q.commandId) { where.push('s.command_id = ?'); p.push(q.commandId); }
  const assets = db.prepare(`
    SELECT a.asset_id, a.asset_tag, a.name, a.model, a.serial_number, a.classification_id, a.classification_name, a.asset_status, a.position_name,
           COALESCE(a.ship_id, a.home_ship_id) AS site_id, s.ship_name AS site_name, s.command_id, s.command_name,
           (SELECT COUNT(*) FROM wrk_v_defect_overview d WHERE d.asset_id = a.asset_id AND d.is_open = 1) AS open_defects
    FROM ast_v_asset_overview a
    LEFT JOIN org_v_ship_current_command s ON s.ship_id = COALESCE(a.ship_id, a.home_ship_id)
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY a.classification_name, s.ship_name, a.asset_tag`).all(...p) as Row[];

  const totals = zero();
  const groups = new Map<string, StatusCounts & { sites: Set<string> }>();
  const direct = { ...zero(), sites: new Set<string>() };
  const listed: Row[] = [];
  for (const a of assets) {
    const path = a.classification_id ? pathOf(String(a.classification_id)) : [];
    let group: string | null = null;
    if (node) {
      const at = path.findIndex((c) => c.id === node.id);
      if (at < 0) continue; // not under the chosen category
      group = path[at + 1]?.id ?? null; // null: classified as the chosen category itself
    } else {
      group = path[0]?.id ?? null;
    }
    const status: EquipmentStatus = (EQUIPMENT_STATUSES as readonly string[]).includes(String(a.asset_status)) ? (a.asset_status as EquipmentStatus) : 'not_recorded';
    const defects = Number(a.open_defects ?? 0);
    const g = group && childOf.has(group) ? (groups.get(group) ?? groups.set(group, { ...zero(), sites: new Set() }).get(group)!) : direct;
    for (const c of [g, totals]) { c[status]++; c.total++; c.openDefects += defects; }
    if (a.site_id) g.sites.add(String(a.site_id));
    if (q.status && status !== q.status) continue; // the status filter narrows the equipment list only
    listed.push({
      assetId: a.asset_id, assetTag: a.asset_tag, name: a.name, model: a.model, serialNumber: a.serial_number, classificationId: a.classification_id, classificationName: a.classification_name,
      status, siteId: a.site_id, siteName: a.site_name, commandName: a.command_name, positionName: a.position_name, openDefects: defects,
    });
  }

  const hasChildren = new Set([...classes.values()].map((c) => c.parentId).filter(Boolean));
  const out = (c: StatusCounts & { sites: Set<string> }) => { const { sites, ...rest } = c; return { ...rest, sites: sites.size }; };
  const rows = children
    .map((c) => ({ classificationId: c.id, code: c.code, name: c.name, hasChildren: hasChildren.has(c.id), direct: false, ...out(groups.get(c.id) ?? { ...zero(), sites: new Set<string>() }) }))
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  if (direct.total > 0) rows.push({ classificationId: node?.id ?? '', code: node?.code ?? '', name: node ? node.name : 'Not classified', hasChildren: false, direct: true, ...out(direct) });

  const commandName = q.commandId ? (db.prepare('SELECT command_name FROM org_v_ship_current_command WHERE command_id = ? LIMIT 1').get(q.commandId) as Row | undefined)?.command_name ?? null : null;
  const shipName = q.shipId ? (db.prepare('SELECT ship_name FROM org_v_ship_current_command WHERE ship_id = ?').get(q.shipId) as Row | undefined)?.ship_name ?? null : null;
  return {
    filters: { commandName, shipName, status: q.status ?? null },
    category: node ? { classificationId: node.id, code: node.code, name: node.name } : null,
    path: node ? pathOf(node.id).map((c) => ({ classificationId: c.id, code: c.code, name: c.name })) : [],
    statuses: EQUIPMENT_STATUSES,
    totals,
    rows,
    assets: listed,
    freshness: localFreshness(ctx),
    generatedAt: new Date().toISOString(),
  };
}

const STATUS_LABEL: Record<EquipmentStatus, string> = {
  in_service: 'In service', under_repair: 'Under repair', out_of_service: 'Out of service', in_store: 'In store', condemned: 'Condemned', not_recorded: 'No status',
};
type CellValue = string | number | boolean | null;
export interface Sheet { name: string; rows: CellValue[][]; widths: number[] }

/** The filters in words, for the heading of an export: "Surface search radar · Northern Naval Area · In store". */
export function equipmentFilterNote(s: Record<string, unknown>): string {
  const f = s.filters as { commandName: string | null; shipName: string | null; status: EquipmentStatus | null };
  const path = (s.path as Array<{ name: string }>).map((p) => p.name).join(' > ') || 'All categories';
  return [path, f.commandName ?? 'All commands', f.shipName ?? 'All ships and stations', f.status ? `Equipment list: ${STATUS_LABEL[f.status]} only` : null].filter(Boolean).join(' · ');
}

/** Two sheets: the summary per category/type with status counts, and the equipment list (status filter applied). */
export function equipmentSheets(s: Record<string, unknown>, generatedBy: string): Sheet[] {
  const rows = s.rows as Array<Record<string, unknown>>;
  const assets = s.assets as Array<Record<string, unknown>>;
  const totals = s.totals as StatusCounts;
  const heading: CellValue[][] = [
    ['Equipment summary by category'], [equipmentFilterNote(s)],
    [`Generated ${String(s.generatedAt).slice(0, 16).replace('T', ' ')} UTC by ${generatedBy}`], [],
  ];
  const inService = (c: Record<string, unknown>) => { const base = Number(c.total) - Number(c.condemned); return base ? Math.round((Number(c.in_service) / base) * 100) : 0; };
  const summary: CellValue[][] = [
    ...heading,
    ['Category / type', 'Code', 'Total', ...EQUIPMENT_STATUSES.map((k) => STATUS_LABEL[k]), 'In service %', 'Open defects', 'Ships / stations'],
    ...rows.map((r) => [String(r.name) + (r.direct && s.category ? ' (no type given)' : ''), String(r.code ?? ''), Number(r.total), ...EQUIPMENT_STATUSES.map((k) => Number(r[k])), inService(r), Number(r.openDefects), Number(r.sites)]),
    ['Total', '', totals.total, ...EQUIPMENT_STATUSES.map((k) => totals[k]), inService(totals as unknown as Record<string, unknown>), totals.openDefects, null],
  ];
  const list: CellValue[][] = [
    ...heading,
    ['Tag', 'Equipment', 'Type', 'Model', 'Serial number', 'Ship / station', 'Command', 'Position', 'Status', 'Open defects'],
    ...assets.map((a) => [a.assetTag, a.name, a.classificationName, a.model, a.serialNumber, a.siteName ?? 'Not fitted', a.commandName, a.positionName, STATUS_LABEL[a.status as EquipmentStatus], a.openDefects].map((v) => (v === undefined ? null : v) as CellValue)),
  ];
  return [
    { name: 'Summary', rows: summary, widths: [34, 22, 8, 11, 13, 15, 10, 12, 10, 12, 13, 16] },
    { name: 'Equipment', rows: list, widths: [20, 34, 28, 14, 18, 22, 22, 22, 15, 13] },
  ];
}
