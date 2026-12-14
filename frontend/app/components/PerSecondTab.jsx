'use client';

import { useEffect, useState } from 'react';
import GoldChart from './GoldChart';
import { fmtClock, fmtInt, fmtSigned } from '../lib/format';

/** Headline product: per-second data + derived metrics (module `timeline`). */
export default function PerSecondTab({ apiGet, region, renderGateError }) {
  const [list, setList] = useState(null);
  const [teamsRes, setTeamsRes] = useState(null);
  const [selected, setSelected] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [curve, setCurve] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [l, tm] = await Promise.all([apiGet(`timeline/games?region=${encodeURIComponent(region)}`), apiGet(`metrics/teams?region=${encodeURIComponent(region)}`)]);
      if (cancelled) return;
      setList(l);
      setTeamsRes(tm);
      const first = l.ok && l.body.games.length ? l.body.games[l.body.games.length - 1].battle_id : null;
      setSelected(first);
    })();
    return () => {
      cancelled = true;
    };
  }, [apiGet, region]);

  useEffect(() => {
    if (!selected) {
      setMetrics(null);
      setCurve(null);
      return undefined;
    }
    let cancelled = false;
    (async () => {
      const [m, tl] = await Promise.all([apiGet(`metrics/game/${selected}`), apiGet(`timeline/${selected}?step=5&fields=gold`)]);
      if (cancelled) return;
      setMetrics(m);
      setCurve(tl);
    })();
    return () => {
      cancelled = true;
    };
  }, [apiGet, selected]);

  if (list && !list.ok) return renderGateError(list, 'Per-Second Data');
  const games = list?.body?.games || [];
  const m = metrics?.ok ? metrics.body : null;
  const code = (side) => (m ? m.teams[side].code : side);
  const points = curve?.ok ? curve.body.frames.map((f) => ({ t: f.t, gold_diff: f.gold_diff })) : [];

  return (
    <div>
      <section className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-header">
          <h2 className="panel-title">Per-second games — {region.toUpperCase()}</h2>
          <div className="controls-row">
            {games.map((g) => (
              <button key={g.battle_id} type="button" className={`btn ${selected === g.battle_id ? 'btn-active' : ''}`} onClick={() => setSelected(g.battle_id)}>
                {g.blue_team} vs {g.red_team} · G{g.game_no}
              </button>
            ))}
            {list && !games.length && (
              <span className="mono" style={{ color: 'var(--muted)' }}>No per-second games in {region}. Try MPL PH, MSL TH or MSC 2026.</span>
            )}
          </div>
        </div>
        <div className="panel-body">
          <p style={{ margin: 0, color: 'var(--muted)' }}>
            Every second of every game: 10 hero positions, gold, XP, level, HP, vision, and every kill and objective.
            Everything below is computed server-side from that timeline. <span className="badge badge-warn">SAMPLE DATA</span>
          </p>
        </div>
      </section>

      {metrics && !metrics.ok && renderGateError(metrics, 'Game Metrics')}

      {m && (
        <>
          <section className="panel" style={{ marginBottom: 16 }}>
            <div className="panel-header">
              <h2 className="panel-title">
                <span className="side-dot side-dot-blue" aria-hidden="true" />{code('blue')} vs <span className="side-dot side-dot-red" aria-hidden="true" />{code('red')}
              </h2>
              <span className="mono" style={{ color: 'var(--muted)' }}>
                {m.game.tournament} · {fmtClock(m.game.duration_sec)} · winner {code(m.game.winner_side)}
              </span>
            </div>
            <div className="panel-body">
              <div className="tile-row" style={{ marginBottom: 16 }}>
                <Tile label="Kills" value={`${m.kills.blue} – ${m.kills.red}`} sub={`${code('blue')} – ${code('red')}`} />
                <Tile label="First blood" value={m.first_blood ? fmtClock(m.first_blood.t) : '—'} sub={m.first_blood ? `${m.first_blood.killer} on ${m.first_blood.victim}` : ''} side={m.first_blood?.team} />
                <Tile label="Turtles" value={`${m.turtles.filter((o) => o.team === 'blue').length} – ${m.turtles.filter((o) => o.team === 'red').length}`} sub={m.turtles.map((o) => fmtClock(o.t)).join(', ')} />
                <Tile label="Lords" value={`${m.lords.filter((o) => o.team === 'blue').length} – ${m.lords.filter((o) => o.team === 'red').length}`} sub={m.lords.map((o) => fmtClock(o.t)).join(', ') || 'none'} />
                <Tile label="Teamfights won" value={`${m.teamfights.won.blue} – ${m.teamfights.won.red}`} sub={`${m.teamfights.count} fights`} />
                <Tile
                  label="Biggest deficit overturned"
                  value={m.comeback.max_deficit_overturned ? fmtInt(m.comeback.max_deficit_overturned) : '0'}
                  sub={m.comeback.is_comeback ? `${code(m.comeback.winner_side)} came back (low point ${fmtClock(m.comeback.at_t)})` : 'Winner never trailed by 3K+'}
                  side={m.comeback.winner_side}
                />
              </div>
              <h3 className="panel-title" style={{ marginBottom: 8 }}>Gold difference, every 5 seconds</h3>
              <GoldChart points={points} duration={m.game.duration_sec} blueCode={code('blue')} redCode={code('red')} />
            </div>
          </section>

          <div className="grid-12" style={{ marginBottom: 16 }}>
            <div className="col-5">
              <section className="panel">
                <div className="panel-header">
                  <h3 className="panel-title">Teamfights</h3>
                  <span className="mono" style={{ color: 'var(--muted)' }}>{m.teamfights.definition}</span>
                </div>
                <div className="table-wrapper" tabIndex={0} role="region" aria-label="Teamfights">
                  <table className="stats-table">
                    <thead>
                      <tr>
                        <th className="align-r">Start</th>
                        <th className="align-l">Where</th>
                        <th className="align-r">Kills</th>
                        <th className="align-l">Winner</th>
                        <th className="align-r">Gold swing</th>
                      </tr>
                    </thead>
                    <tbody>
                      {m.teamfights.list.map((f) => (
                        <tr key={f.start}>
                          <td className="align-r">{fmtClock(f.start)}</td>
                          <td className="align-l">{f.near}</td>
                          <td className="align-r">{f.kills.blue}–{f.kills.red}</td>
                          <td className="align-l">{f.winner ? <><span className={`side-dot side-dot-${f.winner}`} aria-hidden="true" />{code(f.winner)}</> : 'Even'}</td>
                          <td className="align-r">{fmtSigned(f.winner === 'red' ? -f.gold_swing_blue : f.gold_swing_blue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
            <div className="col-7">
              <section className="panel">
                <div className="panel-header">
                  <h3 className="panel-title">Players at 10:00</h3>
                  <span className="mono" style={{ color: 'var(--muted)' }}>gold share = share of own team&apos;s gold</span>
                </div>
                <div className="table-wrapper" tabIndex={0} role="region" aria-label="Players at 10 minutes">
                  <table className="stats-table">
                    <thead>
                      <tr>
                        <th className="align-l">Player</th>
                        <th className="align-l">Hero</th>
                        <th className="align-r">Gold</th>
                        <th className="align-r">Share</th>
                        <th className="align-r">XP</th>
                        <th className="align-r">Lvl</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(m.players_at_10_min || []).map((p) => (
                        <tr key={p.slot}>
                          <th scope="row" className="align-l">
                            <span className={`side-dot side-dot-${p.side}`} aria-hidden="true" />
                            {p.ign} <span className="mono" style={{ color: 'var(--muted)' }}>{p.role}</span>
                          </th>
                          <td className="align-l">{p.hero}</td>
                          <td className="align-r">{fmtInt(p.gold)}</td>
                          <td className="align-r">{p.gold_share_pct.toFixed(1)}%</td>
                          <td className="align-r">{fmtInt(p.xp)}</td>
                          <td className="align-r">{p.level}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </div>
        </>
      )}

      {teamsRes?.ok && (
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Team per-second profile — {region.toUpperCase()}</h2>
            <span className="mono" style={{ color: 'var(--muted)' }}>&lt;5 games flagged · final games only</span>
          </div>
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Team per-second metrics">
            <table className="stats-table">
              <thead>
                <tr>
                  <th className="align-l col-sticky-entity">Team</th>
                  <th className="align-r">G</th>
                  <th className="align-r">W</th>
                  <th className="align-r">Avg 1st turtle</th>
                  <th className="align-r">Turtle ctrl</th>
                  <th className="align-r">Lord ctrl</th>
                  <th className="align-r">Teamfight W%</th>
                  <th className="align-r">GD @10</th>
                  <th className="align-r">First blood</th>
                  <th className="align-r">Comebacks</th>
                </tr>
              </thead>
              <tbody>
                {teamsRes.body.teams.map((t) => (
                  <tr key={t.team_key}>
                    <th scope="row" className="align-l col-sticky-entity">
                      <span className="team-dot" style={{ background: t.color }} />
                      <strong>{t.team_code}</strong>{' '}
                      {t.small_sample_warning && <span className="badge badge-warn" title="Under 5 games sample floor">&lt;5g</span>}
                    </th>
                    <td className="align-r">{t.games}</td>
                    <td className="align-r">{t.wins}</td>
                    <td className="align-r">{t.avg_first_turtle_sec === null ? '—' : fmtClock(t.avg_first_turtle_sec)}</td>
                    <td className="align-r">{pct(t.turtle_control_pct)}</td>
                    <td className="align-r">{pct(t.lord_control_pct)}</td>
                    <td className="align-r">{pct(t.teamfight_win_pct)}</td>
                    <td className={`align-r ${t.avg_gold_diff_at_10 >= 0 ? 'num-win' : 'num-loss'}`}>{t.avg_gold_diff_at_10 === null ? '—' : fmtSigned(t.avg_gold_diff_at_10)}</td>
                    <td className="align-r">{pct(t.first_blood_pct)}</td>
                    <td className="align-r">{t.comeback_wins}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function pct(v) {
  return v === null || v === undefined ? '—' : `${v.toFixed(1)}%`;
}

function Tile({ label, value, sub, side }) {
  return (
    <div className="tile">
      <div className="tile-label">{label}</div>
      <div className="tile-value">
        {side && <span className={`side-dot side-dot-${side}`} aria-hidden="true" />}
        {value}
      </div>
      {sub ? <div className="tile-sub">{sub}</div> : null}
    </div>
  );
}
