'use client';

import { useEffect, useState } from 'react';
import Minimap from './Minimap';
import { fmtClock, fmtInt, fmtSigned } from '../lib/format';

const OVERLAY_KINDS = [
  { id: 'gold-graph', label: 'Gold graph' },
  { id: 'objective-timers', label: 'Objective timers' },
  { id: 'networth', label: 'Net worth' },
  { id: 'minimap', label: 'Minimap' }
];

/** Module `live`: simulated live state + broadcast overlay URLs (browser sources). */
export default function LiveTab({ apiGet, apiPost, region, renderGateError }) {
  const [list, setList] = useState(null);
  const [selected, setSelected] = useState(null);
  const [stateRes, setStateRes] = useState(null);
  const [overlay, setOverlay] = useState(null);
  const [previewKind, setPreviewKind] = useState('gold-graph');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const l = await apiGet(`live/games?region=${encodeURIComponent(region)}`);
      if (cancelled) return;
      setList(l);
      setOverlay(null);
      const first = l.ok ? l.body.games.find((g) => g.live_allowed) || l.body.games[0] : null;
      setSelected(first ? first.battle_id : null);
    })();
    return () => {
      cancelled = true;
    };
  }, [apiGet, region]);

  useEffect(() => {
    if (!selected) {
      setStateRes(null);
      return undefined;
    }
    let cancelled = false;
    async function poll() {
      const s = await apiGet(`live/${selected}/state`);
      if (!cancelled) setStateRes(s);
    }
    poll();
    const id = setInterval(poll, 1000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [apiGet, selected]);

  async function makeOverlay() {
    const r = await apiPost('live/overlay-token', { battle_id: selected, ttl_sec: 14400 });
    setOverlay(r);
  }

  if (list && !list.ok) return renderGateError(list, 'Live Feed');
  const games = list?.body?.games || [];
  const s = stateRes?.ok ? stateRes.body : null;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const overlayUrl = (kind) => `${origin}/overlay/${kind}?battle=${selected}&token=${encodeURIComponent(overlay.body.overlay_token)}`;

  return (
    <div>
      <section className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-header">
          <h2 className="panel-title">Live games — {region.toUpperCase()}</h2>
          <div className="controls-row">
            {games.map((g) => (
              <button
                key={g.battle_id}
                type="button"
                className={`btn ${selected === g.battle_id ? 'btn-active' : ''}`}
                onClick={() => {
                  setSelected(g.battle_id);
                  setOverlay(null);
                }}
              >
                {g.blue_team} vs {g.red_team} · {g.tournament}
                {!g.live_allowed && ' (exclusive)'}
              </button>
            ))}
            {list && !games.length && <span className="mono" style={{ color: 'var(--muted)' }}>No live game in {region}. Try MPL PH or MPL TH.</span>}
          </div>
        </div>
        <div className="panel-body">
          <p style={{ margin: 0, color: 'var(--muted)' }}>
            Simulated live: the backend plays a recorded game second by second. A real ingest would replace the simulator; the feed, overlays and gates stay the same.
          </p>
        </div>
      </section>

      {stateRes && !stateRes.ok && renderGateError(stateRes, 'Live Game')}

      {s && (
        <div className="grid-12">
          <div className="col-7">
            <section className="panel" style={{ marginBottom: 16 }}>
              <div className="panel-body">
                <div className="scoreboard">
                  <div className="score-team">
                    <span className="score-name"><span className="side-dot side-dot-blue" aria-hidden="true" />{s.teams.blue.code}</span>
                    <span className="score-stats">{fmtInt(s.teams.blue.gold)} gold · {s.teams.blue.towers} towers · {s.teams.blue.turtles} turtle · {s.teams.blue.lords} lord</span>
                  </div>
                  <div>
                    <div className="score-clock">{s.teams.blue.kills} – {s.teams.red.kills}</div>
                    <div className="mono" style={{ textAlign: 'center', color: s.phase === 'final' ? 'var(--gold)' : 'var(--win)' }}>
                      {s.phase === 'final' ? `FINAL · ${s.winner} wins` : `● LIVE ${fmtClock(s.t)}`}
                    </div>
                  </div>
                  <div className="score-team score-team-red">
                    <span className="score-name">{s.teams.red.code}<span className="side-dot side-dot-red" aria-hidden="true" style={{ marginLeft: 6, marginRight: 0 }} /></span>
                    <span className="score-stats">{fmtInt(s.teams.red.gold)} gold · {s.teams.red.towers} towers · {s.teams.red.turtles} turtle · {s.teams.red.lords} lord</span>
                  </div>
                </div>
                <p className="mono" style={{ textAlign: 'center', margin: '8px 0 0' }}>
                  Gold diff {fmtSigned(Math.abs(s.gold_diff))} {s.gold_diff >= 0 ? s.teams.blue.code : s.teams.red.code}
                </p>
              </div>
            </section>
            <section className="panel">
              <div className="panel-body">
                <div className="map-stage" style={{ margin: '0 auto' }}>
                  <Minimap players={s.players} label={`Live minimap at ${fmtClock(s.t)}`} />
                </div>
              </div>
            </section>
          </div>
          <div className="col-5">
            <section className="panel" style={{ marginBottom: 16 }}>
              <div className="panel-header"><h3 className="panel-title">Objectives</h3></div>
              <div className="panel-body">
                <ObjectiveLine name="Turtle" o={s.objectives.turtle} t={s.t} />
                <ObjectiveLine name="Lord" o={s.objectives.lord} t={s.t} />
              </div>
            </section>
            <section className="panel" style={{ marginBottom: 16 }}>
              <div className="panel-header"><h3 className="panel-title">Recent events</h3></div>
              <div className="panel-body">
                <ul className="event-list">
                  {[...s.recent_events].reverse().map((e) => (
                    <li key={`${e.t}-${e.type}-${e.killer || e.lane || ''}`}>
                      <span className="mono" style={{ color: 'var(--gold)' }}>{fmtClock(e.t)}</span>
                      <span>
                        <span className={`side-dot side-dot-${e.team}`} aria-hidden="true" />
                        {e.type === 'kill' ? `${e.killer} killed ${e.victim}${e.first_blood ? ' (first blood)' : ''}` : e.type === 'tower' ? `${s.teams[e.team].code} destroyed a ${e.lane} tower (tier ${e.tier})` : `${s.teams[e.team].code} took ${e.type}`}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
            <section className="panel">
              <div className="panel-header">
                <h3 className="panel-title">Broadcast overlays</h3>
                <span className="badge badge-on">OBS / vMix browser source</span>
              </div>
              <div className="panel-body">
                {!overlay && (
                  <button type="button" className="btn btn-active" onClick={makeOverlay}>Generate overlay URLs (4h token)</button>
                )}
                {overlay && !overlay.ok && renderGateError(overlay, 'Overlay Token')}
                {overlay?.ok && (
                  <>
                    <p style={{ marginTop: 0, color: 'var(--muted)' }}>
                      Add each URL as a 1920×1080 browser source with a transparent background. The token expires {new Date(overlay.body.expires_at).toLocaleString()}; treat it like a password.
                    </p>
                    {OVERLAY_KINDS.map((k) => (
                      <div key={k.id} style={{ marginBottom: 8 }}>
                        <label className="mono" htmlFor={`ov-${k.id}`} style={{ display: 'block', color: 'var(--muted)' }}>{k.label}</label>
                        <input id={`ov-${k.id}`} className="url-box" readOnly value={overlayUrl(k.id)} onFocus={(e) => e.target.select()} />
                      </div>
                    ))}
                  </>
                )}
              </div>
            </section>
          </div>
          {overlay?.ok && (
            <div className="col-12">
              <section className="panel">
                <div className="panel-header">
                  <h3 className="panel-title">Overlay preview (transparent areas shown as checkerboard)</h3>
                  <div className="controls-row">
                    {OVERLAY_KINDS.map((k) => (
                      <button key={k.id} type="button" className={`btn ${previewKind === k.id ? 'btn-active' : ''}`} onClick={() => setPreviewKind(k.id)}>
                        {k.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="panel-body">
                  <iframe key={previewKind} title={`Overlay preview: ${previewKind}`} className="overlay-frame" src={overlayUrl(previewKind)} />
                </div>
              </section>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ObjectiveLine({ name, o, t }) {
  let status;
  if (o.alive) status = 'Up now';
  else if (o.next_spawn_t !== null) status = `Spawns in ${fmtClock(o.next_spawn_t - t)}`;
  else status = 'No more spawns';
  return (
    <div className="controls-row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
      <strong>{name}</strong>
      <span className="mono">{status}</span>
      <span className="mono" style={{ color: 'var(--muted)' }}>
        {o.last_taken ? <>last: <span className={`side-dot side-dot-${o.last_taken.team}`} aria-hidden="true" />{fmtClock(o.last_taken.t)}</> : 'not taken yet'}
      </span>
    </div>
  );
}
