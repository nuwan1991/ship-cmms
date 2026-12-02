import { describe, expect, it } from 'vitest';
import { createAsset, createEntity as createAst } from '../../src/modules/m03-assets/service.js';
import { reportDefect } from '../../src/modules/m05-work/service.js';
import { readXlsx } from '../../src/modules/m11-excel/xlsx.js';
import { equipmentSummary } from '../../src/modules/m13-reports/index.js';
import { makeRptEnv } from './rpt-helpers.js';

type Summary = {
  category: { name: string } | null; path: Array<{ name: string }>;
  totals: Record<string, number>; rows: Array<Record<string, any>>; assets: Array<Record<string, any>>;
};

function radarFleet(opts: { devAuth?: boolean } = {}) {
  const env = makeRptEnv(opts);
  const a = env.hubActor();
  const cls = (code: string, name: string, parentId?: string) => createAst(a, 'classification', { code, name, kind: 'equipment', parentId: parentId ?? null }).id as string;
  const sensors = cls('SWBS-400', 'Command and surveillance');
  const radar = cls('SWBS-451', 'Surface search radar', sensors);
  const far = cls('SWBS-451-FAR2127', 'Furuno FAR 2127 radar', radar);
  const fr = cls('SWBS-451-FR1935', 'Furuno FR 1935 radar', radar);
  const comms = cls('SWBS-440', 'Communications', sensors);
  const asset = (name: string, classificationId: string, assetStatus: string, shipId = env.shipId) =>
    createAsset(a, { name, classificationId, homeShipId: shipId, assetStatus }).asset.id as string;
  const far1 = asset('FAR 2127 - KKS', far, 'in_service');
  asset('FAR 2127 - PPD', far, 'under_repair', env.ship2Id);
  asset('FAR 2127 - spare', far, 'in_store');
  asset('FR 1935 - Myladdy', fr, 'out_of_service', env.ship2Id);
  asset('Radar classified only as radar', radar, 'in_service');
  asset('HF set', comms, 'in_service');
  reportDefect(env.asHub(), { title: 'No picture', assetId: far1, shipId: env.shipId });
  return { env, sensors, radar, far, fr };
}

describe('M13 equipment summary by category', () => {
  it('rolls equipment up the category tree, with status counts and open defects per sub-category', () => {
    const { env, sensors, radar, far } = radarFleet();

    const top = equipmentSummary(env.ctx) as Summary;
    const sensorRow = top.rows.find((r) => r.classificationId === sensors)!;
    expect(sensorRow).toMatchObject({ name: 'Command and surveillance', total: 6, hasChildren: true, openDefects: 1 });
    expect(top.totals).toMatchObject({ total: 6, in_service: 3, under_repair: 1, in_store: 1, out_of_service: 1 });

    const r = equipmentSummary(env.ctx, { classificationId: radar }) as Summary;
    expect(r.path.map((p) => p.name)).toEqual(['Command and surveillance', 'Surface search radar']);
    expect(r.rows.map((x) => [x.name, x.total, x.direct])).toEqual([
      ['Furuno FAR 2127 radar', 3, false],
      ['Furuno FR 1935 radar', 1, false],
      ['Surface search radar', 1, true], // classified as the category itself
    ]);
    expect(r.rows[0]).toMatchObject({ in_service: 1, under_repair: 1, in_store: 1, openDefects: 1, sites: 2, hasChildren: false });
    expect(r.totals.total).toBe(5); // the HF set is not a radar
    expect(r.assets).toHaveLength(5);

    const leaf = equipmentSummary(env.ctx, { classificationId: far }) as Summary;
    expect(leaf.rows).toEqual([expect.objectContaining({ direct: true, total: 3 })]);
    expect(leaf.assets.find((x) => x.name === 'FAR 2127 - KKS')).toMatchObject({ status: 'in_service', siteName: 'Ship One', openDefects: 1 });
  });

  it('filters by ship and rejects an unknown category', async () => {
    const { env, radar } = radarFleet({ devAuth: true });
    const one = equipmentSummary(env.ctx, { classificationId: radar, shipId: env.ship2Id }) as Summary;
    expect(one.assets.map((x) => x.name).sort()).toEqual(['FAR 2127 - PPD', 'FR 1935 - Myladdy']);
    expect(one.totals).toMatchObject({ total: 2, under_repair: 1, out_of_service: 1 });

    const get = (url: string) => env.app.inject({ method: 'GET', url, headers: { 'x-dev-user': 'u1' } });
    const http = await get(`/api/v1/reports/equipment-summary?classificationId=${radar}`);
    expect(http.statusCode).toBe(200);
    expect(http.json().totals.total).toBe(5);
    expect((await get(`/api/v1/reports/equipment-summary?classificationId=${env.shipId}`)).statusCode).toBe(404);

    // Excel download with the same filters: a summary sheet and the equipment list (here only equipment in store).
    const x = await get(`/api/v1/reports/equipment-summary/xlsx?classificationId=${radar}&status=in_store`);
    expect(x.statusCode).toBe(200);
    expect(x.headers['content-type']).toContain('spreadsheetml');
    const [summary, list] = readXlsx(new Uint8Array(x.rawPayload));
    expect(summary!.name).toBe('Summary');
    expect(String(summary!.rows[1]![0])).toContain('Command and surveillance > Surface search radar');
    expect(String(summary!.rows[1]![0])).toContain('In store only');
    const head = summary!.rows.findIndex((r) => r[0] === 'Category / type');
    expect(summary!.rows[head + 1]!.slice(0, 3)).toEqual(['Furuno FAR 2127 radar', 'SWBS-451-FAR2127', 3]);
    expect(summary!.rows.at(-1)![0]).toBe('Total');
    const lhead = list!.rows.findIndex((r) => r[0] === 'Tag');
    expect(list!.rows.slice(lhead + 1).map((r) => r[1])).toEqual(['FAR 2127 - spare']);
  });
});
