import { applyMigrations, discoverMigrations, expandMacros } from '../src/platform/db/migrate.js';
import { openDatabase, type Db } from '../src/platform/db/open.js';
import { createPlatformRegistry, type EntityRegistry } from '../src/platform/entity-registry.js';
import { uuidv7 } from '../src/platform/ids.js';
import type { LocalIdentity } from '../src/platform/identity.js';
import type { WriteContext } from '../src/platform/records.js';

export const hubIdentity: LocalIdentity = { installationId: uuidv7(), kind: 'hub', code: 'HQ', name: 'Fleet HQ' };
export const shipIdentity: LocalIdentity = { installationId: uuidv7(), kind: 'ship', code: 'SHIP1', name: 'Test Ship' };

/** Use up an installation's numbers of a sequence, leaving `leave`, so the one after fails with RANGE_EXHAUSTED. */
export function exhaustNumbers(db: Db, installationId: string, sequenceCode: string, leave = 0): void {
  const w = (db.prepare('SELECT width FROM sys_number_sequence WHERE code = ? AND deleted_at IS NULL').get(sequenceCode) as { width: number } | undefined)?.width ?? 6;
  db.prepare(`INSERT INTO sys_number_counter (installation_id, sequence_code, next_value) VALUES (?, ?, ?)
    ON CONFLICT(installation_id, sequence_code) DO UPDATE SET next_value = excluded.next_value`).run(installationId, sequenceCode, 10 ** w - leave);
}

export interface TestEnv {
  db: Db;
  registry: EntityRegistry;
  ctx(who?: LocalIdentity): WriteContext;
}

/** In-memory DB with platform migrations and two throwaway entities (one mutable, one event). */
export function makeEnv(): TestEnv {
  const db = openDatabase(':memory:');
  applyMigrations(db, discoverMigrations());
  db.exec(
    expandMacros(`
    CREATE TABLE ast_thing ({{SYNC_COLUMNS}} name TEXT NOT NULL, meta TEXT);
    {{TRIGGERS_MUTABLE ast_thing}}
    CREATE TABLE ast_thing_event ({{EVENT_COLUMNS}} thing_id TEXT NOT NULL, note TEXT);
    {{TRIGGERS_EVENT ast_thing_event}}
  `),
  );
  const registry = createPlatformRegistry();
  registry.register({ type: 'ast.thing', module: 'M03', table: 'ast_thing', recordClass: 'owner_mutable', distribution: 'record' });
  registry.register({ type: 'ast.thing_event', module: 'M03', table: 'ast_thing_event', recordClass: 'event', requires: ['ast.thing'], distribution: 'record' });
  return {
    db,
    registry,
    ctx: (who = hubIdentity) => ({
      db,
      registry,
      installation: who,
      actor: { userId: 'user-1', snapshot: { displayName: 'Test User' } },
      correlationId: uuidv7(),
    }),
  };
}
