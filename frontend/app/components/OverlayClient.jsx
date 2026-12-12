'use client';

import { useEffect, useState } from 'react';
import GoldChart from './GoldChart';
import Minimap from './Minimap';
import { fmtClock, fmtInt, fmtSigned } from '../lib/format';

/**
 * Transparent 1920x1080 browser-source overlay fed by the live SSE stream.
 * Kinds: gold-graph, objective-timers, networth, minimap.
 */
export default function OverlayClient({ kind, battle, token }) {
  const [state, setState] = useState(null);
  const [history, setHistory] = useState([]);
  const [status, setStatus] = useState('connecting');

  useEffect(() => {
    const prev = { html: document.documentElement.style.background, body: document.body.style.background };
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    return () => {
      document.documentElement.style.background = prev.html;
      document.body.style.background = prev.body;
    };
  }, []);

  useEffect(() => {
    if (!battle || !token) {
      setStatus('missing-token');
      return undefined;
    }
    const es = new EventSource(`/api/overlay/stream?battle=${encodeURIComponent(battle)}&token=${encodeURIComponent(token)}`);
    es.addEventListener('init', (e) => {
      const d = JSON.parse(e.data);
      setState(d.state);
      setHistory(d.gold_history);
      setStatus('live');
    });
    es.addEventListener('tick', (e) => {
      const s = JSON.parse(e.data);
      setState(s);
      setHistory((h) => {
        const last = h[h.length - 1];
        if (last && s.t < last.t) return [{ t: s.t, gold_diff: s.gold_diff }]; // game restarted
        if (last && s.t === last.t) return h;
        return [...h, { t: s.t, gold_diff: s.gold_diff }];
      });
      setStatus('live');
    });
    es.addEventListener('expired', () => {
      setStatus('expired');
      es.close();
    });
    es.onerror = () => setStatus((st) => (st === 'expired' ? st : 'reconnecting'));
    return () => es.close();
  }, [battle, token]);

  const stage = { position: 'fixed', inset: 0, width: '100vw', height: '100vh', background: 'transparent', overflow: 'hidden', fontFamily: 'var(--sans)', color: 'var(--text)' };
  const card = { position: 'absolute', background: 'rgba(15, 15, 26, 0.88)', border: '1px solid var(--border-strong)', padding: '12px 16px' };

  if (status === 'expired' || status === 'missing-token') {
    return (
      <div style={stage}>
        <div style={{ ...card, top: 16, right: 16, fontSize: 12, color: 'var(--muted)' }}>
          {status === 'expired' ? 'Overlay token expired. Generate a new URL in the portal.' : 'Overlay URL is missing its token.'}
        </div>
      </div>
    );
  }
  if (!state) {
    return (
      <div style={stage}>
        <div style={{ ...card, top: 16, right: 16, fontSize: 12, color: 'var(--muted)' }}>Connecting to live feed…</div>
      </div>
    );
  }

  const blue = state.teams.blue;
  const red = state.teams.red;
  const header = (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8, gap: 16 }}>
      <strong style={{ fontSize: 16, letterSpacing: '0.04em' }}>
        <span className="side-dot side-dot-blue" aria-hidden="true" />{blue.code} {blue.kills} – {red.kills} {red.code}
        <span className="side-dot side-dot-red" aria-hidden="true" style={{ marginLeft: 6 }} />
      </strong>
      <span className="mono" style={{ color: state.phase === 'final' ? 'var(--gold)' : 'var(--muted)' }}>
        {state.phase === 'final' ? `FINAL · ${state.winner}` : fmtClock(state.t)}
      </span>
    </div>
  );

  return (
    <div style={stage}>
      {status === 'reconnecting' && <div style={{ ...card, top: 16, left: 16, fontSize: 11, color: 'var(--muted)', padding: '4px 8px' }}>reconnecting…</div>}

      {kind === 'gold-graph' && (
        <div style={{ ...card, left: '50%', bottom: 48, transform: 'translateX(-50%)', width: 820 }}>
          {header}
          <GoldChart points={history} duration={Math.max(state.t, 600)} blueCode={blue.code} redCode={red.code} interactive={false} showTable={false} height={190} width={780} title="Live gold difference" />
        </div>
      )}

      {kind === 'objective-timers' && (
        <div style={{ ...card, top: 48, right: 48, width: 300 }}>
          {header}
          <Timer name="TURTLE" o={state.objectives.turtle} t={state.t} teams={state.teams} />
          <Timer name="LORD" o={state.objectives.lord} t={state.t} teams={state.teams} />
        </div>
      )}

      {kind === 'networth' && <Networth state={state} card={card} header={header} />}

      {kind === 'minimap' && (
        <div style={{ ...card, left: 24, bottom: 24, width: 360, padding: 8 }}>
          <div style={{ position: 'relative', width: '100%', aspectRatio: '1 / 1' }}>
            <Minimap players={state.players} label="Live minimap" />
          </div>
        </div>
      )}
    </div>
  );
}

function Timer({ name, o, t, teams }) {
  const value = o.alive ? 'UP' : o.next_spawn_t !== null ? fmtClock(o.next_spawn_t - t) : '—';
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '6px 0', borderTop: '1px solid var(--border)' }}>
      <span style={{ fontWeight: 700, letterSpacing: '0.06em' }}>{name}</span>
      <span className="mono" style={{ fontSize: 22, fontWeight: 700, color: o.alive ? 'var(--gold)' : 'var(--text)' }}>{value}</span>
      <span style={{ fontSize: 12, color: 'var(--muted)', minWidth: 80, textAlign: 'right' }}>
        {o.last_taken ? <><span className={`side-dot side-dot-${o.last_taken.team}`} aria-hidden="true" />{teams[o.last_taken.team].code}</> : 'not taken'}
      </span>
    </div>
  );
}

function Networth({ state, card, header }) {
  const max = Math.max(...state.players.map((p) => p.gold), 1);
  const side = (s) => state.players.filter((p) => p.side === s);
  const lead = state.gold_diff;
  return (
    <div style={{ ...card, left: '50%', bottom: 48, transform: 'translateX(-50%)', width: 900 }}>
      {header}
      <div style={{ textAlign: 'center', fontSize: 13, color: 'var(--muted)', marginBottom: 8 }}>
        Team gold {fmtInt(state.teams.blue.gold)} – {fmtInt(state.teams.red.gold)} · lead{' '}
        <strong style={{ color: 'var(--text)' }}>{fmtSigned(Math.abs(lead))} {lead >= 0 ? state.teams.blue.code : state.teams.red.code}</strong>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
        {['blue', 'red'].map((s) => (
          <div key={s} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {side(s).map((p) => (
              <div key={p.slot} style={{ display: 'grid', gridTemplateColumns: '110px 1fr 56px', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <span style={{ whiteSpace: 'nowrap' }}>{p.ign}</span>
                <span style={{ height: 14, display: 'block' }}>
                  <span style={{ display: 'block', height: '100%', width: `${(p.gold / max) * 100}%`, background: `var(--side-${s})`, borderRadius: '0 4px 4px 0' }} />
                </span>
                <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{(p.gold / 1000).toFixed(1)}K</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
