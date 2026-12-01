/**
 * Readable numbers (equipment tags, label, defect, work order, transfer and office reference numbers).
 *
 * Every installation numbers its own records with a purely local counter. The installation code is part of
 * every number, e.g. SLN-EQ-HQ-000123 or SLN-DF-NNC-000045, and installation codes are unique fleet-wide,
 * so two installations can never issue the same number and no installation needs the hub before it can
 * create records (DECISIONS D78, superseding the hub-granted ranges of D04/D31).
 *
 * Prefix and width come from a module's built-in default (registerSequence) unless the hub has defined the
 * sequence as data (sys_number_sequence), which wins. Hub-granted ranges (grantRange) are no longer needed;
 * they are kept only so existing setup commands keep working and old data still validates.
 */
import type { Db } from './db/open.js';
import type { LocalIdentity } from './identity.js';
import { AppError } from './errors.js';
import { createRecord, type Row, type WriteContext } from './records.js';

/** Default number of digits after the installation code. */
export const NUMBER_WIDTH = 6;
/** Installation codes appear in every number: 2-5 capital letters or digits, e.g. HQ, NNC, UTH, P625. */
export const INSTALLATION_CODE_PATTERN = /^[A-Z0-9]{2,5}$/;

export function assertInstallationCode(code: string): string {
  if (!INSTALLATION_CODE_PATTERN.test(code)) {
    throw new AppError('VALIDATION_FAILED', `Installation code "${code}" must be 2 to 5 capital letters or digits (for example HQ, NNC, UTH or P625); it becomes part of every number this installation issues`);
  }
  return code;
}

interface SequenceDefault { prefix: string; width: number; description?: string }
const defaults = new Map<string, SequenceDefault>();

/** A module declares its sequences once, at import time. */
export function registerSequence(code: string, prefix: string, description?: string, width = NUMBER_WIDTH): void {
  defaults.set(code, { prefix, width, ...(description ? { description } : {}) });
}

export const formatNumber = (prefix: string, installationCode: string, n: number, width: number): string =>
  `${prefix}-${installationCode}-${String(n).padStart(width, '0')}`;

function sequence(db: Db, code: string): SequenceDefault {
  const row = db.prepare('SELECT prefix, width FROM sys_number_sequence WHERE code = ? AND deleted_at IS NULL').get(code) as { prefix: string; width: number } | undefined;
  const found = row ?? defaults.get(code);
  if (!found) throw new AppError('DEPENDENCY_MISSING', `Number sequence ${code} is not defined`);
  return found;
}

const maxFor = (width: number) => 10 ** width - 1;

/** Next number for this installation. Never needs the hub. */
export function nextNumber(db: Db, who: LocalIdentity, sequenceCode: string): { value: number; tag: string } {
  return db.transaction(() => {
    const seq = sequence(db, sequenceCode);
    assertInstallationCode(who.code);
    const value = counter(db, who, sequenceCode);
    if (value > maxFor(seq.width)) throw new AppError('RANGE_EXHAUSTED', `All ${maxFor(seq.width)} ${sequenceCode} numbers of this installation are used`, { sequenceCode });
    db.prepare(`INSERT INTO sys_number_counter (installation_id, sequence_code, next_value) VALUES (?, ?, ?)
      ON CONFLICT(installation_id, sequence_code) DO UPDATE SET next_value = excluded.next_value`).run(who.installationId, sequenceCode, value + 1);
    return { value, tag: formatNumber(seq.prefix, who.code, value, seq.width) };
  })();
}

/** Numbers this installation can still issue (for the low-water warning in the UI). */
export function rangeRemaining(db: Db, who: LocalIdentity, sequenceCode: string): number {
  let width = NUMBER_WIDTH;
  try { width = sequence(db, sequenceCode).width; } catch { /* unknown sequence: report the default capacity */ }
  return Math.max(0, maxFor(width) - (counter(db, who, sequenceCode) - 1));
}

const counter = (db: Db, who: LocalIdentity, sequenceCode: string): number =>
  (db.prepare('SELECT next_value FROM sys_number_counter WHERE installation_id = ? AND sequence_code = ?').get(who.installationId, sequenceCode) as { next_value: number } | undefined)?.next_value ?? 1;

/** Hub only: define a sequence as data, overriding the module's default prefix or width. Optional. */
export function defineSequence(ctx: WriteContext, s: { code: string; prefix: string; width: number; description?: string }): Row {
  return createRecord(ctx, 'sys.number_sequence', { code: s.code, prefix: s.prefix, width: s.width, description: s.description ?? null });
}

/**
 * Deprecated (D78): installations no longer need ranges. Still records a grant so older setup commands and
 * scripts run without error, but numbering ignores it.
 */
export function grantRange(ctx: WriteContext, g: { sequenceCode: string; installationId: string; size: number }): Row {
  if (!Number.isInteger(g.size) || g.size < 1) throw new AppError('VALIDATION_FAILED', 'Range size must be a positive integer');
  return ctx.db.transaction(() => {
    const seq = ctx.db.prepare('SELECT 1 FROM sys_number_sequence WHERE code = ? AND deleted_at IS NULL').get(g.sequenceCode);
    if (!seq && !defaults.has(g.sequenceCode)) throw new AppError('NOT_FOUND', `Number sequence ${g.sequenceCode} is not defined`);
    const { next } = ctx.db.prepare('SELECT COALESCE(MAX(range_end), 0) + 1 AS next FROM sys_number_range WHERE sequence_code = ?').get(g.sequenceCode) as { next: number };
    return createRecord(ctx, 'sys.number_range', { sequence_code: g.sequenceCode, allocated_to_installation_id: g.installationId, range_start: next, range_end: next + g.size - 1 });
  })();
}
