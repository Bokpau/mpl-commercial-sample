'use client';

import { useEffect, useState } from 'react';
import { fmtClock } from '../lib/format';

/** Module `export` (raw per-second files in the public schema) + plan usage for every tenant. */
export default function ExportTab({ apiGet, profile, region, renderGateError }) {
  const [list, setList] = useState(null);
  const [usage, setUsage] = useState(null);
  const [status, setStatus] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [l, u] = await Promise.all([apiGet(`export/games?region=${encodeURIComponent(region)}`), apiGet('me/usage')]);
      if (cancelled) return;
      setList(l);
      setUsage(u);
    })();
    return () => {
      cancelled = true;
    };
  }, [apiGet, region]);

  async function download(battleId, format) {
    setStatus(`Downloading ${battleId}.${format}…`);
    const res = await fetch(`/api/proxy/export/${battleId}?format=${format}`, { headers: { 'x-demo-tenant': profile }, cache: 'no-store' });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setStatus(`HTTP ${res.status} ${body.error || ''}: ${body.message || ''}`);
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${battleId}.timeline-v1.${format}`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus(`Saved ${a.download} (${(blob.size / 1024).toFixed(0)} KB, schema ${res.headers.get('x-schema-version')})`);
  }

  const u = usage?.ok ? usage.body : null;

  return (
    <div className="grid-12">
      <div className="col-8">
        {list && !list.ok ? (
          renderGateError(list, 'Raw Export')
        ) : (
          <section className="panel">
            <div className="panel-header">
              <h2 className="panel-title">Raw per-second export — {region.toUpperCase()}</h2>
              <span className="mono" style={{ color: 'var(--muted)' }}>public schema timeline-v1 · see docs/timeline-schema-v1.md</span>
            </div>
            <div className="table-wrapper" tabIndex={0} role="region" aria-label="Exportable games">
              <table className="stats-table">
                <thead>
                  <tr>
                    <th className="align-l">Game</th>
                    <th className="align-l">Tournament</th>
                    <th className="align-r">Duration</th>
                    <th className="align-r">Rows (CSV)</th>
                    <th className="align-l">Download</th>
                  </tr>
                </thead>
                <tbody>
                  {(list?.body?.games || []).map((g) => (
                    <tr key={g.battle_id}>
                      <th scope="row" className="align-l">{g.blue_team} vs {g.red_team} · G{g.game_no} <span className="mono" style={{ color: 'var(--muted)' }}>{g.battle_id}</span></th>
                      <td className="align-l">{g.tournament}</td>
                      <td className="align-r">{fmtClock(g.duration_sec)}</td>
                      <td className="align-r">{((g.duration_sec + 1) * 10).toLocaleString('en-US')}</td>
                      <td className="align-l">
                        <div className="controls-row">
                          <button type="button" className="btn" onClick={() => download(g.battle_id, 'csv')}>CSV</button>
                          <button type="button" className="btn" onClick={() => download(g.battle_id, 'json')}>JSON</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {status && <p className="mono" role="status" style={{ padding: '0 16px 12px', color: 'var(--muted)' }}>{status}</p>}
          </section>
        )}
      </div>
      <div className="col-4">
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Your plan usage</h2>
          </div>
          <div className="panel-body">
            {u ? (
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                <li>Plan: <strong>{u.tier}</strong></li>
                <li>Requests today: <strong>{u.requests_today.toLocaleString('en-US')}</strong>{u.requests_per_day ? ` of ${u.requests_per_day.toLocaleString('en-US')}` : ' (no cap)'}</li>
                <li>Post-game delay: <strong>{u.release_delay_sec ? `${Math.round(u.release_delay_sec / 60)} min after the game ends` : 'none'}</strong></li>
                <li>Attribution: <strong>{u.attribution_required || 'not required'}</strong></li>
              </ul>
            ) : (
              <p className="mono" style={{ color: 'var(--muted)' }}>Loading…</p>
            )}
            <p style={{ color: 'var(--muted)', marginBottom: 0 }}>Every request is metered per licence (backend/logs/usage.jsonl), which is what you bill and enforce plan limits from.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
