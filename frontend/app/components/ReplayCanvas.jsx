'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Minimap from './Minimap';
import { fmtClock, fmtSigned } from '../lib/format';

/**
 * Replay Studio on the per-second timeline (public schema timeline-v1):
 * every second, all 10 heroes, HP bars, scrubber, play/pause, macro findings and telestrator ink.
 */
export default function ReplayCanvas({ replay }) {
  const [sec, setSec] = useState(45);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(4);
  const [drawEnabled, setDrawEnabled] = useState(true);
  const [penColor, setPenColor] = useState('#ffd700');
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);

  const duration = replay?.game?.duration_sec || 0;
  const col = useMemo(() => {
    const idx = {};
    (replay?.window?.columns || []).forEach((c, i) => (idx[c] = i));
    return idx;
  }, [replay]);

  useEffect(() => {
    // open just after the laning rotations start, so heroes are spread out on the map
    setSec(Math.min(45, replay?.game?.duration_sec || 0));
    setPlaying(false);
    clearInk();
  }, [replay?.game?.battle_id]);

  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => {
      setSec((s) => {
        if (s + 1 > duration) {
          setPlaying(false);
          return duration;
        }
        return s + 1;
      });
    }, 1000 / speed);
    return () => clearInterval(id);
  }, [playing, speed, duration]);

  const frame = replay?.frames?.[sec] || replay?.frames?.[0];
  const units = useMemo(() => {
    if (!frame) return [];
    return replay.players.map((p) => {
      const v = frame.players[p.slot];
      return { slot: p.slot, side: p.side, ign: p.ign, x: v[col.x], y: v[col.y], hp: v[col.hp], hp_max: v[col.hp_max], alive: v[col.alive], gold: v[col.gold], level: v[col.level], hero: p.hero, role: p.role };
    });
  }, [frame, replay, col]);

  function getPoint(e) {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * canvas.width, y: ((e.clientY - rect.top) / rect.height) * canvas.height };
  }
  function handlePointerDown(e) {
    if (!drawEnabled) return;
    const ctx = canvasRef.current.getContext('2d');
    const pt = getPoint(e);
    drawingRef.current = true;
    ctx.strokeStyle = penColor;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  }
  function handlePointerMove(e) {
    if (!drawingRef.current || !drawEnabled) return;
    const ctx = canvasRef.current.getContext('2d');
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  }
  function handlePointerUp() {
    drawingRef.current = false;
  }
  function clearInk() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
  }

  if (!replay || !frame) return null;
  const blue = replay.teams.blue;
  const red = replay.teams.red;
  const findings = replay.macro_findings || [];

  return (
    <div className="grid-12">
      <div className="col-7">
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              {replay.game.tournament}: {blue.code} vs {red.code} · G{replay.game.game_no}
            </h3>
            <div className="controls-row">
              <span className="mono">{fmtClock(sec)} / {fmtClock(duration)}</span>
              <span className="badge">
                Gold {fmtSigned(frame.gold_diff)} {frame.gold_diff >= 0 ? blue.code : red.code}
              </span>
            </div>
          </div>
          <div className="panel-body">
            <div className="map-stage">
              <Minimap players={units} label={`Minimap at ${fmtClock(sec)}`} />
              <canvas
                ref={canvasRef}
                width={480}
                height={480}
                className="ink-canvas"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={handlePointerUp}
              />
            </div>

            <div className="controls-row" style={{ marginTop: 12 }}>
              <button type="button" className={`btn ${playing ? 'btn-active' : ''}`} onClick={() => setPlaying((p) => !p)}>
                {playing ? 'Pause' : 'Play'}
              </button>
              {[1, 4, 16].map((s) => (
                <button key={s} type="button" className={`btn ${speed === s ? 'btn-active' : ''}`} onClick={() => setSpeed(s)}>
                  {s}x
                </button>
              ))}
              <label className="mono" htmlFor="replay-scrubber">Second</label>
              <input
                id="replay-scrubber"
                type="range"
                min={0}
                max={duration}
                value={sec}
                onChange={(e) => setSec(Number(e.target.value))}
                style={{ flex: 1 }}
              />
            </div>

            <div className="controls-row" style={{ marginTop: 12 }}>
              <button type="button" className={`btn ${drawEnabled ? 'btn-active' : ''}`} onClick={() => setDrawEnabled((v) => !v)}>
                {drawEnabled ? 'Telestrator Pen: ON' : 'Telestrator Pen: OFF'}
              </button>
              <button type="button" className={`btn ${penColor === '#ffd700' ? 'btn-active' : ''}`} onClick={() => setPenColor('#ffd700')}>Gold Ink</button>
              <button type="button" className={`btn ${penColor === '#2bd49b' ? 'btn-active' : ''}`} onClick={() => setPenColor('#2bd49b')}>Green Ink</button>
              <button type="button" className="btn" onClick={clearInk}>Clear Drawings</button>
            </div>
          </div>
        </div>
      </div>

      <div className="col-5">
        <div className="panel" style={{ marginBottom: 16 }}>
          <div className="panel-header">
            <h3 className="panel-title">Macro Findings (from per-second data)</h3>
          </div>
          <div className="panel-body" style={{ maxHeight: 300, overflowY: 'auto' }}>
            {findings.map((f) => (
              <button
                key={`${f.sec}-${f.type}-${f.label}`}
                type="button"
                className={`finding-btn ${Math.abs(sec - f.sec) <= 2 ? 'finding-btn-active' : ''}`}
                onClick={() => {
                  setPlaying(false);
                  setSec(Math.max(0, f.sec - 5));
                }}
              >
                <span className="mono" style={{ color: 'var(--gold)' }}>{fmtClock(f.sec)}</span>
                <span>
                  {f.team && <span className={`side-dot side-dot-${f.team}`} aria-hidden="true" />}
                  {f.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Heroes at {fmtClock(sec)}</h3>
          </div>
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Hero state at the selected second" style={{ maxBlockSize: 300 }}>
            <table className="stats-table">
              <thead>
                <tr>
                  <th className="align-l">Player</th>
                  <th className="align-l">Hero</th>
                  <th className="align-r">Lvl</th>
                  <th className="align-r">Gold</th>
                  <th className="align-r">HP</th>
                </tr>
              </thead>
              <tbody>
                {units.map((u) => (
                  <tr key={u.slot}>
                    <th scope="row" className="align-l">
                      <span className={`side-dot side-dot-${u.side}`} aria-hidden="true" />
                      {u.ign} <span className="mono" style={{ color: 'var(--muted)' }}>{u.role}</span>
                    </th>
                    <td className="align-l">{u.hero}</td>
                    <td className="align-r">{u.level}</td>
                    <td className="align-r">{u.gold.toLocaleString('en-US')}</td>
                    <td className="align-r">{u.alive ? `${Math.round((u.hp / u.hp_max) * 100)}%` : 'dead'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
