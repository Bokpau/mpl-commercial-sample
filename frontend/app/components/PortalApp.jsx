'use client';

import { useEffect, useMemo, useState } from 'react';
import ReplayCanvas from './ReplayCanvas';

const PROFILES = [
  { id: 'ph_data', label: 'Buyer 1: PH Data Only' },
  { id: 'ph_producer', label: 'Buyer 2: PH Broadcast Desk' },
  { id: 'global_full', label: 'Buyer 3: Global Pro Org (All 3)' }
];

const REGIONS = [
  { id: 'mpl-ph', label: 'MPL PH S17' },
  { id: 'mpl-id', label: 'MPL ID S17' },
  { id: 'msc-2026', label: 'MSC 2026' },
  { id: 'all', label: 'All Tournaments' }
];

const TABS = [
  { id: 'standings', label: '1. Standings (Data)' },
  { id: 'players', label: '1. Players (Data)' },
  { id: 'producer', label: '2. Stats Producer Pack' },
  { id: 'replay', label: '3. Replay Studio' }
];

function fmtDur(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function PortalApp() {
  const [profile, setProfile] = useState('ph_data');
  const [region, setRegion] = useState('mpl-ph');
  const [activeTab, setActiveTab] = useState('standings');
  const [playerSort, setPlayerSort] = useState({ key: 'kda', dir: 'desc' });

  const [me, setMe] = useState(null);
  const [standingsRes, setStandingsRes] = useState(null);
  const [playersRes, setPlayersRes] = useState(null);
  const [producerRes, setProducerRes] = useState(null);
  const [replayListRes, setReplayListRes] = useState(null);
  const [selectedReplay, setSelectedReplay] = useState(null);
  const [loading, setLoading] = useState(false);

  async function apiGet(path) {
    const res = await fetch(`/api/proxy/${path}`, {
      headers: { 'x-demo-tenant': profile },
      cache: 'no-store'
    });
    const body = await res.json();
    return { ok: res.ok, status: res.status, body };
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const [meR, stR, plR, prR, rpR] = await Promise.all([
        apiGet('me'),
        apiGet(`standings?region=${encodeURIComponent(region)}`),
        apiGet(`players?region=${encodeURIComponent(region)}`),
        apiGet(`producer/match-pack?region=${encodeURIComponent(region)}&teamA=TLPH&teamB=ONIC`),
        apiGet(`replay/games?region=${encodeURIComponent(region)}`)
      ]);
      if (cancelled) return;
      setMe(meR.ok ? meR.body : null);
      setStandingsRes(stR);
      setPlayersRes(plR);
      setProducerRes(prR);
      setReplayListRes(rpR);

      if (rpR.ok && rpR.body.games?.length) {
        const firstId = rpR.body.games[0].battle_id;
        const detail = await apiGet(`replay/${firstId}`);
        if (!cancelled) setSelectedReplay(detail.ok ? detail.body : null);
      } else {
        setSelectedReplay(null);
      }
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [profile, region]);

  async function selectReplayGame(battleId) {
    const detail = await apiGet(`replay/${battleId}`);
    if (detail.ok) setSelectedReplay(detail.body);
  }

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
          Enforced server-side in backend/lib/auth.js. Switch to Buyer 2 or Buyer 3 above to test upgrade entitlements.
        </p>
      </div>
    );
  }

  return (
    <div className="page-shell">
      <header className="topbar">
        <div>
          <h1 className="brand-title">MPL Commercial Platform — Sample</h1>
          <p className="brand-sub">
            One backend · One tenant key · Region-scoped Data (#1) + One-Folder Producer (#2) + Replay Studio (#3)
          </p>
        </div>

        <div className="controls-row" aria-label="Demo Buyer Switcher">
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
                  Regions: {me.regions.includes('*') ? 'GLOBAL (*)' : me.regions.join(', ')}
                </span>
                {['data', 'producer', 'replay'].map((mod) => (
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
node toolkit/pull.js match-pack \\
  --region ${region} --teamA TLPH --teamB ONIC
node toolkit/check-ledger.js work/example-ph-pack`}
                    </pre>
                  </div>
                </section>
              </div>
              <div className="col-7">
                <section className="panel">
                  <div className="panel-header">
                    <h2 className="panel-title">Live API Output — TLPH vs ONIC Match Pack</h2>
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

      {/* TAB 4: REPLAY STUDIO */}
      <div role="tabpanel" aria-labelledby="tab-replay" hidden={activeTab !== 'replay'}>
        {activeTab === 'replay' && (
          replayListRes && !replayListRes.ok ? (
            renderGateError(replayListRes, 'Replay Tool Module')
          ) : (
            <div>
              <section className="panel" style={{ marginBottom: 16 }}>
                <div className="panel-header">
                  <h2 className="panel-title">Licensed Replays ({region.toUpperCase()})</h2>
                  <div className="controls-row">
                    {(replayListRes?.body?.games || []).map((g) => (
                      <button
                        key={g.battle_id}
                        type="button"
                        className={`btn ${selectedReplay?.battle_id === g.battle_id ? 'btn-active' : ''}`}
                        onClick={() => selectReplayGame(g.battle_id)}
                      >
                        {g.tournament}: {g.blue_team} vs {g.red_team} ({g.battle_id})
                      </button>
                    ))}
                    {!(replayListRes?.body?.games || []).length && (
                      <span className="mono" style={{ color: 'var(--muted)' }}>
                        No sample replay keyframes in {region} — try MPL PH S17, MSC 2026, or All Tournaments.
                      </span>
                    )}
                  </div>
                </div>
              </section>
              {selectedReplay && <ReplayCanvas replay={selectedReplay} />}
            </div>
          )
        )}
      </div>
    </div>
  );
}
