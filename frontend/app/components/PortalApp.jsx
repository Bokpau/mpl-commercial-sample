'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import ReplayCanvas from './ReplayCanvas';
import PerSecondTab from './PerSecondTab';
import LiveTab from './LiveTab';
import ExportTab from './ExportTab';
import { fmtDur } from '../lib/format';

// One demo buyer per package (see COMMERCIAL-BLUEPRINT.md). Keys stay server-side in the proxy.
const PROFILES = [
  { id: 'ph_league', label: 'League Partner (PH)' },
  { id: 'ph_producer', label: 'Broadcast Live (PH)' },
  { id: 'ph_data', label: 'Regional Data (PH)' },
  { id: 'team_scout', label: 'Team Scouting (TH + MSC)' },
  { id: 'creator', label: 'Creator (PH + TH)' },
  { id: 'raw_feed', label: 'Raw Feed (all)' },
  { id: 'global_full', label: 'Global All-Access' }
];

const REGIONS = [
  { id: 'mpl-ph', label: 'MPL PH S17' },
  { id: 'mpl-id', label: 'MPL ID S17' },
  { id: 'msl-th', label: 'MSL Thailand (sample)' },
  { id: 'msc-2026', label: 'MSC 2026' },
  { id: 'licensed', label: 'All my regions' }
];

const TABS = [
  { id: 'per-second', label: 'Per-Second Data' },
  { id: 'live', label: 'Live + Overlays' },
  { id: 'replay', label: 'Replay Studio' },
  { id: 'standings', label: 'Standings' },
  { id: 'players', label: 'Players' },
  { id: 'producer', label: 'Producer Pack' },
  { id: 'export', label: 'Export + Usage' }
];

const MATCHUPS = {
  'mpl-ph': ['TLPH', 'ONIC'],
  'msl-th': ['BKN', 'LNP'],
  'msc-2026': ['TLPH', 'SRG'],
  'mpl-id': ['TLID', 'RRQ'],
  licensed: ['TLPH', 'ONIC']
};

export default function PortalApp() {
  const [profile, setProfile] = useState('ph_league');
  const [region, setRegion] = useState('mpl-ph');
  const [activeTab, setActiveTab] = useState('per-second');
  const [playerSort, setPlayerSort] = useState({ key: 'kda', dir: 'desc' });

  const [me, setMe] = useState(null);
  const [standingsRes, setStandingsRes] = useState(null);
  const [playersRes, setPlayersRes] = useState(null);
  const [producerRes, setProducerRes] = useState(null);
  const [loading, setLoading] = useState(false);

  const apiGet = useCallback(
    async (path) => {
      const res = await fetch(`/api/proxy/${path}`, { headers: { 'x-demo-tenant': profile }, cache: 'no-store' });
      const body = await res.json();
      return { ok: res.ok, status: res.status, body };
    },
    [profile]
  );

  const apiPost = useCallback(
    async (path, payload) => {
      const res = await fetch(`/api/proxy/${path}`, {
        method: 'POST',
        headers: { 'x-demo-tenant': profile, 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        cache: 'no-store'
      });
      const body = await res.json();
      return { ok: res.ok, status: res.status, body };
    },
    [profile]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const meR = await apiGet('me');
      if (!cancelled) setMe(meR.ok ? meR.body : null);
      const q = `region=${encodeURIComponent(region)}`;
      if (activeTab === 'standings') {
        const r = await apiGet(`standings?${q}`);
        if (!cancelled) setStandingsRes(r);
      } else if (activeTab === 'players') {
        const r = await apiGet(`players?${q}`);
        if (!cancelled) setPlayersRes(r);
      } else if (activeTab === 'producer') {
        const [a, b] = MATCHUPS[region] || MATCHUPS.licensed;
        const r = await apiGet(`producer/match-pack?${q}&teamA=${a}&teamB=${b}`);
        if (!cancelled) setProducerRes(r);
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [apiGet, region, activeTab]);

  const sortedPlayers = useMemo(() => {
    const list = playersRes?.ok ? [...playersRes.body.players] : [];
    const { key, dir } = playerSort;
    list.sort((a, b) => {
      const av = a[key];
      const bv = b[key];
      const cmp = typeof av === 'string' ? av.localeCompare(bv) : av - bv;
      return dir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [playersRes, playerSort]);

  function toggleSort(key) {
    setPlayerSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' }
        : { key, dir: key === 'ign' || key === 'team_code' ? 'asc' : 'desc' }
    );
  }

  function renderSortArrow(key) {
    if (playerSort.key !== key) return <span className="sort-arrow">↕</span>;
    return (
      <span className="sort-arrow sort-arrow-active">
        {playerSort.dir === 'asc' ? '↑' : '↓'}
      </span>
    );
  }

  function renderGateError(res, contextLabel) {
    if (!res || res.ok) return null;
    return (
      <div className="gate-box" role="alert">
        <h3 className="gate-title">
          HTTP {res.status} — {res.body?.error || 'ACCESS BLOCKED'} ({contextLabel})
        </h3>
        <p style={{ margin: '0 0 8px' }}>{res.body?.message}</p>
        <p className="mono" style={{ margin: 0, color: 'var(--muted)' }}>
          Enforced server-side in backend/lib/auth.js. Switch the demo buyer above to see what each package unlocks.
        </p>
      </div>
    );
  }

  return (
    <div className="page-shell">
      <header className="topbar">
        <div>
          <h1 className="brand-title">MLBB Per-Second Data Service — Sample</h1>
          <p className="brand-sub">
            Every second of every pro game, for any region · One backend · One licence key per buyer · Live, post-game, export
          </p>
        </div>

        <div className="controls-row" role="group" aria-label="Demo buyer switcher">
          {PROFILES.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`btn ${profile === p.id ? 'btn-active' : ''}`}
              onClick={() => setProfile(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </header>

      {/* Entitlement strip + Region scope switcher */}
      <section className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-header">
          <div className="controls-row">
            <span className="mono" style={{ color: 'var(--muted)' }}>ACTIVE LICENSE:</span>
            <strong>{me ? `${me.name} (${me.tier})` : loading ? 'Loading...' : 'Offline'}</strong>
            {me && (
              <>
                <span className="badge badge-on">
                  Regions: {me.regions.includes('*') ? 'ALL (internal)' : me.regions.join(', ')}
                </span>
                {me.limits?.release_delay_sec ? <span className="badge badge-warn">Post-game delay {Math.round(me.limits.release_delay_sec / 60)} min</span> : null}
                {me.limits?.requests_per_day ? <span className="badge">Cap {me.limits.requests_per_day}/day</span> : null}
                {(me.all_modules || []).map((mod) => (
                  <span
                    key={mod}
                    className={`badge ${me.modules.includes(mod) ? 'badge-on' : 'badge-off'}`}
                  >
                    {mod}: {me.modules.includes(mod) ? 'ON' : 'LOCKED'}
                  </span>
                ))}
              </>
            )}
          </div>

          <div className="controls-row" aria-label="Region Scope Filter">
            <span className="mono" style={{ color: 'var(--muted)' }}>REGION:</span>
            {REGIONS.map((r) => (
              <button
                key={r.id}
                type="button"
                className={`btn ${region === r.id ? 'btn-active' : ''}`}
                onClick={() => setRegion(r.id)}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Product tabs */}
      <div className="tablist" role="tablist" aria-label="Commercial Product Views">
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            type="button"
            role="tab"
            className="tab-btn"
            aria-selected={activeTab === t.id}
            onClick={() => setActiveTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: STANDINGS */}
      <div role="tabpanel" aria-labelledby="tab-standings" hidden={activeTab !== 'standings'}>
        {activeTab === 'standings' && (
          standingsRes && !standingsRes.ok ? (
            renderGateError(standingsRes, 'Standings')
          ) : (
            <section className="panel">
              <div className="panel-header">
                <h2 className="panel-title">Standings — {region.toUpperCase()}</h2>
                <span className="mono" style={{ color: 'var(--muted)' }}>
                  Sorted by game_seq · Aliases resolved server-side (Rule 0)
                </span>
              </div>
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="standings-caption"
                className="table-wrapper"
              >
                <table className="stats-table">
                  <caption id="standings-caption">
                    Sample computed standings for {region}. Raw team names like &quot;Echo&quot; and &quot;Fnatic ONIC PH&quot; are merged into canonical team keys on the backend.
                  </caption>
                  <thead>
                    <tr>
                      <th className="align-r col-sticky-rank">#</th>
                      <th className="align-l col-sticky-entity">Team</th>
                      <th className="align-r">Match W-L</th>
                      <th className="align-r">Match WR%</th>
                      <th className="align-r">Game W-L</th>
                      <th className="align-r">Diff</th>
                      <th className="align-r">Game WR%</th>
                      <th className="align-r">Avg Dur</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(standingsRes?.body?.standings || []).map((row) => (
                      <tr key={row.team_key}>
                        <td className={`align-r col-sticky-rank ${row.rank === 1 ? 'num-leader' : ''}`}>
                          {row.rank}
                        </td>
                        <th scope="row" className="align-l col-sticky-entity">
                          <span className="team-dot" style={{ background: row.color }} />
                          <strong>{row.team_code}</strong>{' '}
                          <span style={{ color: 'var(--muted)', fontWeight: 400 }}>{row.team_name}</span>
                        </th>
                        <td className="align-r">{row.match_wins}-{row.match_losses}</td>
                        <td className="align-r">{row.match_wr.toFixed(1)}%</td>
                        <td className="align-r">{row.game_wins}-{row.game_losses}</td>
                        <td className={`align-r ${row.game_diff >= 0 ? 'num-win' : 'num-loss'}`}>
                          {row.game_diff >= 0 ? `+${row.game_diff}` : row.game_diff}
                        </td>
                        <td className="align-r">{row.game_wr.toFixed(1)}%</td>
                        <td className="align-r">{fmtDur(row.avg_duration_sec)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )
        )}
      </div>

      {/* TAB 2: PLAYERS */}
      <div role="tabpanel" aria-labelledby="tab-players" hidden={activeTab !== 'players'}>
        {activeTab === 'players' && (
          playersRes && !playersRes.ok ? (
            renderGateError(playersRes, 'Player Stats')
          ) : (
            <section className="panel">
              <div className="panel-header">
                <h2 className="panel-title">Player Leaderboard — {region.toUpperCase()}</h2>
                <span className="mono" style={{ color: 'var(--muted)' }}>
                  Click column headers to sort · &lt;5 games flagged
                </span>
              </div>
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="players-caption"
                className="table-wrapper"
              >
                <table className="stats-table">
                  <caption id="players-caption">
                    Sample player averages computed server-side from alias-resolved player keys.
                  </caption>
                  <thead>
                    <tr>
                      <th className="align-r col-sticky-rank">#</th>
                      <th className="align-l col-sticky-entity">
                        <button type="button" className="sort-btn" onClick={() => toggleSort('ign')}>
                          Player{renderSortArrow('ign')}
                        </button>
                      </th>
                      <th className="align-l">Role</th>
                      <th className="align-l">
                        <button type="button" className="sort-btn" onClick={() => toggleSort('team_code')}>
                          Team{renderSortArrow('team_code')}
                        </button>
                      </th>
                      <th className="align-r">
                        <button type="button" className="sort-btn" onClick={() => toggleSort('games')}>
                          G{renderSortArrow('games')}
                        </button>
                      </th>
                      <th className="align-r">
                        <button type="button" className="sort-btn" onClick={() => toggleSort('win_rate')}>
                          WR%{renderSortArrow('win_rate')}
                        </button>
                      </th>
                      <th className="align-r">
                        <button type="button" className="sort-btn" onClick={() => toggleSort('kda')}>
                          KDA{renderSortArrow('kda')}
                        </button>
                      </th>
                      <th className="align-r">K / D / A</th>
                      <th className="align-r">
                        <button type="button" className="sort-btn" onClick={() => toggleSort('kp_pct')}>
                          KP%{renderSortArrow('kp_pct')}
                        </button>
                      </th>
                      <th className="align-r">
                        <button type="button" className="sort-btn" onClick={() => toggleSort('gpm')}>
                          GPM{renderSortArrow('gpm')}
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedPlayers.map((p, idx) => (
                      <tr key={p.player_key}>
                        <td className={`align-r col-sticky-rank ${idx === 0 ? 'num-leader' : ''}`}>
                          {idx + 1}
                        </td>
                        <th scope="row" className="align-l col-sticky-entity">
                          <strong>{p.ign}</strong>{' '}
                          {p.small_sample_warning && (
                            <span className="badge badge-warn" title="Under 5 games sample floor">
                              &lt;5g
                            </span>
                          )}
                        </th>
                        <td className="align-l mono">{p.role}</td>
                        <td className="align-l">
                          <span className="team-dot" style={{ background: p.team_color }} />
                          {p.team_code}
                        </td>
                        <td className="align-r">{p.games}</td>
                        <td className="align-r">{p.win_rate.toFixed(1)}%</td>
                        <td className={`align-r ${idx === 0 ? 'num-leader' : ''}`}>{p.kda.toFixed(2)}</td>
                        <td className="align-r">
                          {p.avg_kills.toFixed(1)} / {p.avg_deaths.toFixed(1)} / {p.avg_assists.toFixed(1)}
                        </td>
                        <td className="align-r">{p.kp_pct.toFixed(1)}%</td>
                        <td className="align-r">{p.gpm}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )
        )}
      </div>

      {/* TAB 3: STATS PRODUCER PACK */}
      <div role="tabpanel" aria-labelledby="tab-producer" hidden={activeTab !== 'producer'}>
        {activeTab === 'producer' && (
          producerRes && !producerRes.ok ? (
            renderGateError(producerRes, 'Stats Producer Module')
          ) : (
            <div className="grid-12">
              <div className="col-5">
                <section className="panel">
                  <div className="panel-header">
                    <h2 className="panel-title">Sellable One-Folder AI Pack</h2>
                    <span className="badge badge-on">Zero DB Creds</span>
                  </div>
                  <div className="panel-body">
                    <p style={{ marginTop: 0 }}>
                      Buyers unzip <span className="mono">stats-producer-pack/</span>, drop their tenant key into <span className="mono">.env</span>, and open the folder in <strong>Claude Code, Antigravity, or ChatGPT</strong>.
                    </p>
                    <p style={{ color: 'var(--muted)' }}>
                      They pay their own AI tokens; you sell the folder license + scoped API access.
                    </p>
                    <pre className="code-block">
{`cd stats-producer-pack
node toolkit/pull.js metrics teams --region ${region}
node toolkit/pull.js match-pack --region ${region} \\
  --teamA ${(MATCHUPS[region] || MATCHUPS.licensed)[0]} --teamB ${(MATCHUPS[region] || MATCHUPS.licensed)[1]}
node toolkit/check-ledger.js work/example-per-second-story`}
                    </pre>
                  </div>
                </section>
              </div>
              <div className="col-7">
                <section className="panel">
                  <div className="panel-header">
                    <h2 className="panel-title">API Output — {(MATCHUPS[region] || MATCHUPS.licensed).join(' vs ')} Match Pack</h2>
                    <span className="mono" style={{ color: 'var(--muted)' }}>
                      GET /api/producer/match-pack
                    </span>
                  </div>
                  <div className="panel-body">
                    <pre className="code-block" style={{ maxHeight: 380 }}>
                      {JSON.stringify(producerRes?.body || {}, null, 2)}
                    </pre>
                  </div>
                </section>
              </div>
            </div>
          )
        )}
      </div>

      {/* PER-SECOND (headline product) */}
      <div role="tabpanel" aria-labelledby="tab-per-second" hidden={activeTab !== 'per-second'}>
        {activeTab === 'per-second' && <PerSecondTab key={profile} apiGet={apiGet} region={region} renderGateError={renderGateError} />}
      </div>

      {/* LIVE + OVERLAYS */}
      <div role="tabpanel" aria-labelledby="tab-live" hidden={activeTab !== 'live'}>
        {activeTab === 'live' && <LiveTab key={profile} apiGet={apiGet} apiPost={apiPost} region={region} renderGateError={renderGateError} />}
      </div>

      {/* REPLAY STUDIO */}
      <div role="tabpanel" aria-labelledby="tab-replay" hidden={activeTab !== 'replay'}>
        {activeTab === 'replay' && <ReplayTab key={profile} apiGet={apiGet} region={region} renderGateError={renderGateError} />}
      </div>

      {/* EXPORT + USAGE */}
      <div role="tabpanel" aria-labelledby="tab-export" hidden={activeTab !== 'export'}>
        {activeTab === 'export' && <ExportTab key={profile} apiGet={apiGet} profile={profile} region={region} renderGateError={renderGateError} />}
      </div>
    </div>
  );
}

function ReplayTab({ apiGet, region, renderGateError }) {
  const [list, setList] = useState(null);
  const [replay, setReplay] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const l = await apiGet(`replay/games?region=${encodeURIComponent(region)}`);
      if (cancelled) return;
      setList(l);
      setReplay(null);
      if (l.ok && l.body.games.length) {
        const d = await apiGet(`replay/${l.body.games[l.body.games.length - 1].battle_id}`);
        if (!cancelled) setReplay(d);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [apiGet, region]);

  async function select(battleId) {
    setReplay(await apiGet(`replay/${battleId}`));
  }

  if (list && !list.ok) return renderGateError(list, 'Replay Studio');
  const games = list?.body?.games || [];
  return (
    <div>
      <section className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-header">
          <h2 className="panel-title">Replay Studio ({region.toUpperCase()})</h2>
          <div className="controls-row">
            {games.map((g) => (
              <button key={g.battle_id} type="button" className={`btn ${replay?.body?.game?.battle_id === g.battle_id ? 'btn-active' : ''}`} onClick={() => select(g.battle_id)}>
                {g.blue_team} vs {g.red_team} · G{g.game_no}
              </button>
            ))}
            {list && !games.length && <span className="mono" style={{ color: 'var(--muted)' }}>No per-second games in {region}.</span>}
          </div>
        </div>
      </section>
      {replay && !replay.ok && renderGateError(replay, 'Replay')}
      {replay?.ok && <ReplayCanvas replay={replay.body} />}
    </div>
  );
}
