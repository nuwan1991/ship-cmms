import { useEffect, useState } from 'react';
import { api, apiDownload, qs, saveBlob, type Freshness } from '../../platform/api';
import { can } from '../../platform/permissions';
import { t } from '../../platform/i18n';
import { useSystem } from '../../platform/system';
import { toLocalDisplay } from '../../platform/time';
import { ErrorNotice } from '../../platform/ui';
import { useList } from '../../platform/useList';

const RPT = '/api/v1/reports';
const STATUSES = ['in_service', 'under_repair', 'out_of_service', 'in_store', 'condemned', 'not_recorded'] as const;
type Status = (typeof STATUSES)[number];
type Counts = Record<Status, number> & { total: number; openDefects: number };
interface Group extends Counts { classificationId: string; code: string; name: string; hasChildren: boolean; direct: boolean; sites: number }
interface Asset {
  assetId: string; assetTag: string; name: string; model: string | null; serialNumber: string | null; classificationName: string | null;
  status: Status; siteName: string | null; commandName: string | null; positionName: string | null; openDefects: number;
}
interface Summary {
  category: { classificationId: string; name: string } | null; path: Array<{ classificationId: string; code: string; name: string }>;
  totals: Counts; rows: Group[]; assets: Asset[]; freshness: Freshness; generatedAt: string;
}

/** Status colour: in service green, under repair amber, out of service red, the rest neutral (shared with fleet status). */
const TONE: Record<Status, string> = { in_service: 'st-operational', under_repair: 'st-semi_operational', out_of_service: 'st-non_operational', in_store: 'st-none', condemned: 'st-none', not_recorded: 'st-none' };
const Pill = ({ status }: { status: Status }) => <span className={`pill ${TONE[status]}`}>{t(`rpt.eq.status.${status}`)}</span>;
const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

/**
 * Equipment summary by category: pick a level of the equipment classification (e.g. Surface search radar) and see each type under it
 * with how many are in service, under repair, out of service or in store, their open defects and where they are fitted.
 */
export function EquipmentScreen() {
  const { tz } = useSystem();
  const commands = useList('/api/v1/org/commands', { limit: '500' });
  const ships = useList('/api/v1/org/ships', { limit: '500' });
  const [classificationId, setClassificationId] = useState('');
  const [commandId, setCommandId] = useState('');
  const [shipId, setShipId] = useState('');
  const [only, setOnly] = useState<Status | ''>('');
  const [d, setD] = useState<Summary | null>(null);
  const [error, setError] = useState<Error | null>(null);
  useEffect(() => {
    let live = true;
    api<Summary>('GET', `${RPT}/equipment-summary${qs({ classificationId: classificationId || undefined, commandId: commandId || undefined, shipId: shipId || undefined })}`)
      .then((r) => { if (live) { setD(r); setError(null); } }, (e: Error) => live && setError(e));
    return () => { live = false; };
  }, [classificationId, commandId, shipId]);
  const open = (id: string) => { setClassificationId(id); setOnly(''); };
  const [busy, setBusy] = useState(false);
  const excel = async () => {
    setBusy(true);
    try {
      const f = await apiDownload(`${RPT}/equipment-summary/xlsx${qs({ classificationId: classificationId || undefined, commandId: commandId || undefined, shipId: shipId || undefined, status: only || undefined })}`);
      saveBlob(f.blob, f.fileName); setError(null);
    } catch (e) { setError(e as Error); } finally { setBusy(false); }
  };
  const commandName = commands.items.find((c) => c.id === commandId)?.name;
  const shipName = ships.items.find((s) => s.id === shipId)?.name;

  const tot = d?.totals;
  const assets = (d?.assets ?? []).filter((a) => !only || a.status === only);
  const working = tot ? tot.total - tot.condemned : 0;

  return (
    <section className="report print-area equipment-print">
      <div className="print-only">
        <h1>{t('rpt.title.equipment')}</h1>
        <p>{[d?.path.map((p) => p.name).join(' › ') || t('rpt.eq.all_categories'), commandName ? String(commandName) : t('rpt.filter.all_commands'), shipName ? String(shipName) : t('rpt.eq.all_sites'), only ? t('rpt.eq.equipment_only', { status: t(`rpt.eq.status.${only}`), n: String(assets.length) }) : null].filter(Boolean).join(' · ')}</p>
        <p className="muted">{d ? t('rpt.eq.printed', { when: toLocalDisplay(d.generatedAt, tz) }) : null}</p>
      </div>
      <div className="page-head no-print">
        <h1>{t('rpt.title.equipment')}</h1>
        <div className="tools">
          <label className="inline">{t('rpt.filter.command')}
            <select value={commandId} onChange={(e) => setCommandId(e.target.value)}>
              <option value="">{t('rpt.filter.all_commands')}</option>
              {commands.items.map((c) => <option key={c.id} value={c.id}>{String(c.name)}</option>)}
            </select>
          </label>
          <label className="inline">{t('rpt.filter.ship')}
            <select value={shipId} onChange={(e) => setShipId(e.target.value)}>
              <option value="">{t('rpt.eq.all_sites')}</option>
              {ships.items.map((s) => <option key={s.id} value={s.id}>{String(s.name)}</option>)}
            </select>
          </label>
          {can('rpt.report.export') ? <button onClick={() => void excel()} disabled={!d || busy}>{t('rpt.eq.excel')}</button> : null}
          <button className="primary" onClick={() => window.print()} disabled={!d}>{t('rpt.eq.pdf')}</button>
        </div>
      </div>
      <ErrorNotice error={error} />
      {d && tot ? (
        <>
          {d.freshness.asOf ? <div className={`banner no-print ${d.freshness.stale ? 'warn' : 'info'}`} role="status">{t(d.freshness.stale ? 'rpt.stale_data' : 'rpt.asof', { when: toLocalDisplay(d.freshness.asOf, tz) })}</div> : <div className="banner warn no-print" role="status">{t('rpt.never')}</div>}

          <nav aria-label={t('rpt.eq.path')} className="hint no-print">
            {d.path.length ? <button type="button" className="link" onClick={() => open('')}>{t('rpt.eq.all_categories')}</button> : <strong>{t('rpt.eq.all_categories')}</strong>}
            {d.path.map((p, i) => (
              <span key={p.classificationId}> â€º {i === d.path.length - 1 ? <strong>{p.name}</strong> : <button type="button" className="link" onClick={() => open(p.classificationId)}>{p.name}</button>}</span>
            ))}
          </nav>

          <ul className="tiles fleet-kpis" aria-label={t('rpt.eq.totals')}>
            <li className="tile"><span className="l">{t('rpt.eq.total')}</span><span className="n">{tot.total}</span><span className="l">{t('rpt.eq.open_defects', { n: String(tot.openDefects) })}</span></li>
            {STATUSES.filter((s) => tot[s] > 0 || s === 'in_service' || s === 'under_repair' || s === 'out_of_service').map((s) => (
              <li key={s} className={`tile${only === s ? ' warn' : ''}`}>
                <button type="button" className="link" style={{ textAlign: 'left' }} aria-pressed={only === s} onClick={() => setOnly(only === s ? '' : s)} title={t('rpt.eq.show_only')}>
                  <span className="l"><span className={`swatch ${TONE[s]}`} />{t(`rpt.eq.status.${s}`)}</span>
                </button>
                <span className={`n ${TONE[s]}`}>{tot[s]}</span>
                <span className="l">{s === 'condemned' ? '' : t('rpt.eq.pct', { n: String(pct(tot[s], working)) })}</span>
              </li>
            ))}
          </ul>

          <div className="panel">
            <h2>{d.category ? t('rpt.eq.types_of', { name: d.category.name }) : t('rpt.eq.categories')}</h2>
            <div className="table-wrap"><table>
              <thead><tr>
                <th scope="col">{t('rpt.eq.col.category')}</th><th scope="col">{t('rpt.eq.total')}</th>
                {STATUSES.map((s) => <th key={s} scope="col">{t(`rpt.eq.status.${s}`)}</th>)}
                <th scope="col">{t('rpt.eq.col.serviceable')}</th><th scope="col">{t('rpt.col.open_defects')}</th><th scope="col">{t('rpt.eq.col.sites')}</th>
              </tr></thead>
              <tbody>
                {d.rows.map((r) => (
                  <tr key={`${r.classificationId}-${r.direct}`}>
                    <td>
                      {r.hasChildren && !r.direct ? <button type="button" className="link" onClick={() => open(r.classificationId)}><strong>{r.name}</strong> â€º</button>
                        : !r.direct && r.classificationId ? <button type="button" className="link" onClick={() => open(r.classificationId)}>{r.name}</button>
                        : <span>{r.name}{r.direct && d.category ? <div className="muted">{t('rpt.eq.direct')}</div> : null}</span>}
                    </td>
                    <td><strong>{r.total}</strong></td>
                    {STATUSES.map((s) => <td key={s} className={r[s] ? '' : 'muted'}>{r[s]}</td>)}
                    <td>
                      {pct(r.in_service, r.total - r.condemned)}%
                      <span className="stackbar" aria-hidden style={{ display: 'flex', minWidth: 80 }}>
                        <span className="seg st-operational" style={{ width: `${pct(r.in_service, r.total)}%` }} />
                        <span className="seg st-semi_operational" style={{ width: `${pct(r.under_repair, r.total)}%` }} />
                        <span className="seg st-non_operational" style={{ width: `${pct(r.out_of_service, r.total)}%` }} />
                      </span>
                    </td>
                    <td>{r.openDefects || <span className="muted">0</span>}</td>
                    <td>{r.sites}</td>
                  </tr>
                ))}
                {d.rows.length === 0 ? <tr><td colSpan={STATUSES.length + 5} className="empty">{t('rpt.empty')}</td></tr> : null}
              </tbody>
            </table></div>
            <p className="hint no-print">{t('rpt.eq.help')}</p>
          </div>

          <div className="panel" style={{ marginTop: 16 }}>
            <h2>{only ? t('rpt.eq.equipment_only', { status: t(`rpt.eq.status.${only}`), n: String(assets.length) }) : t('rpt.eq.equipment', { n: String(assets.length) })}</h2>
            <div className="table-wrap"><table>
              <thead><tr>
                <th scope="col">{t('rpt.eq.col.tag')}</th><th scope="col">{t('rpt.eq.col.name')}</th><th scope="col">{t('rpt.eq.col.type')}</th>
                <th scope="col">{t('rpt.eq.col.site')}</th><th scope="col">{t('rpt.col.status')}</th><th scope="col">{t('rpt.col.open_defects')}</th>
              </tr></thead>
              <tbody>
                {assets.map((a) => (
                  <tr key={a.assetId}>
                    <td className="nowrap">{a.assetTag}</td>
                    <td>{a.name}{a.serialNumber ? <div className="muted">S/N {a.serialNumber}</div> : null}</td>
                    <td>{a.classificationName ?? ''}</td>
                    <td>{a.siteName ?? <span className="muted">{t('rpt.eq.no_site')}</span>}{a.positionName ? <div className="muted">{a.positionName}</div> : null}</td>
                    <td><Pill status={a.status} /></td>
                    <td>{a.openDefects || <span className="muted">0</span>}</td>
                  </tr>
                ))}
                {assets.length === 0 ? <tr><td colSpan={6} className="empty">{t('rpt.empty')}</td></tr> : null}
              </tbody>
            </table></div>
          </div>
        </>
      ) : null}
    </section>
  );
}
