'use client';

import { useEffect, useRef, useState } from 'react';

function fmtClock(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function ReplayCanvas({ replay }) {
  const [frameIdx, setFrameIdx] = useState(0);
  const [drawEnabled, setDrawEnabled] = useState(true);
  const [penColor, setPenColor] = useState('#ffd700');
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    setFrameIdx(0);
    clearInk();
  }, [replay?.battle_id]);

  const frame = replay?.keyframes?.[frameIdx] || replay?.keyframes?.[0];

  function getPoint(e) {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height
    };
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
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function jumpToSecond(sec) {
    if (!replay?.keyframes?.length) return;
    let bestIdx = 0;
    let bestDiff = Infinity;
    replay.keyframes.forEach((kf, i) => {
      const diff = Math.abs(kf.sec - sec);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    });
    setFrameIdx(bestIdx);
  }

  if (!replay || !frame) return null;

  return (
    <div className="grid-12">
      <div className="col-7">
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">{replay.title}</h3>
            <div className="controls-row">
              <span className="mono">Clock {fmtClock(frame.sec)}</span>
              <span className={`badge ${frame.gold_diff >= 0 ? 'badge-on' : ''}`}>
                Gold {frame.gold_diff >= 0 ? `+${frame.gold_diff}` : frame.gold_diff}
              </span>
            </div>
          </div>
          <div className="panel-body">
            <div className="map-stage">
              {/* 2D Land of Dawn schematic SVG */}
              <svg viewBox="0 0 100 100" className="map-svg" aria-label="2D Replay Minimap">
                {/* Base quadrants & lanes */}
                <rect x="0" y="0" width="100" height="100" fill="#101722" />
                <line x1="10" y1="90" x2="90" y2="10" stroke="#1f2d40" strokeWidth="5" />
                <polyline points="12,88 12,12 88,12" fill="none" stroke="#1b2638" strokeWidth="4" />
                <polyline points="12,88 88,88 88,12" fill="none" stroke="#1b2638" strokeWidth="4" />
                {/* River diagonal */}
                <line x1="20" y1="20" x2="80" y2="80" stroke="#163047" strokeWidth="4" strokeDasharray="3 2" />
                {/* Bases */}
                <rect x="6" y="84" width="10" height="10" fill="#1d4ed8" stroke="#60a5fa" strokeWidth="0.8" />
                <rect x="84" y="6" width="10" height="10" fill="#991b1b" stroke="#f87171" strokeWidth="0.8" />
                {/* Turtle & Lord pits */}
                <circle cx="37" cy="37" r="3.5" fill="none" stroke="#38bdf8" strokeWidth="0.7" />
                <circle cx="63" cy="63" r="3.5" fill="none" stroke="#ffd700" strokeWidth="0.7" />
                {/* Units */}
                {frame.units.map((u) => (
                  <g key={`${u.team}-${u.ign}`}>
                    <circle
                      cx={u.x}
                      cy={u.y}
                      r="3.2"
                      fill={u.team === 'blue' ? '#3b82f6' : '#ef4444'}
                      stroke="#eef0f7"
                      strokeWidth="0.7"
                    />
                    <text
                      x={u.x}
                      y={u.y - 4.5}
                      textAnchor="middle"
                      fill="#eef0f7"
                      fontSize="3.1"
                      fontFamily="monospace"
                    >
                      {u.ign}
                    </text>
                  </g>
                ))}
              </svg>

              {/* Freehand telestrator canvas */}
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
              <label className="mono" htmlFor="replay-scrubber">
                Timeline ({frameIdx + 1}/{replay.keyframes.length})
              </label>
              <input
                id="replay-scrubber"
                type="range"
                min={0}
                max={replay.keyframes.length - 1}
                value={frameIdx}
                onChange={(e) => setFrameIdx(Number(e.target.value))}
                style={{ flex: 1 }}
              />
            </div>

            <div className="controls-row" style={{ marginTop: 12 }}>
              <button
                type="button"
                className={`btn ${drawEnabled ? 'btn-active' : ''}`}
                onClick={() => setDrawEnabled((v) => !v)}
              >
                {drawEnabled ? 'Telestrator Pen: ON' : 'Telestrator Pen: OFF'}
              </button>
              <button
                type="button"
                className={`btn ${penColor === '#ffd700' ? 'btn-active' : ''}`}
                onClick={() => setPenColor('#ffd700')}
              >
                Gold Ink
              </button>
              <button
                type="button"
                className={`btn ${penColor === '#2bd49b' ? 'btn-active' : ''}`}
                onClick={() => setPenColor('#2bd49b')}
              >
                Green Ink
              </button>
              <button type="button" className="btn" onClick={clearInk}>
                Clear Drawings
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="col-5">
        <div className="panel" style={{ marginBottom: 16 }}>
          <div className="panel-header">
            <h3 className="panel-title">Macro Findings (Server-Computed)</h3>
          </div>
          <div className="panel-body">
            {replay.macro_findings.map((f) => (
              <button
                key={`${f.sec}-${f.label}`}
                type="button"
                className={`finding-btn ${frame.sec === f.sec ? 'finding-btn-active' : ''}`}
                onClick={() => jumpToSecond(f.sec)}
              >
                <span className="mono" style={{ color: 'var(--gold)' }}>
                  {fmtClock(f.sec)}
                </span>
                <span>{f.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Desktop Helper Architecture</h3>
            <span className="badge badge-warn">Local Optional</span>
          </div>
          <div className="panel-body">
            <p style={{ marginTop: 0, color: 'var(--muted)' }}>
              Matches <span className="mono">replay_tool/WEB-MIGRATION-PLAN.md</span>:
            </p>
            <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
              <li><strong>Web App (this UI):</strong> Auth, region gating, 2D 1s map, telestrator ink, VOD sync.</li>
              <li><strong>Buyer Desktop Helper (Mac/Win):</strong> Runs heavy <span className="mono">yt-dlp</span>, <span className="mono">ffmpeg</span>, and Python CV hero-ring jobs on the buyer&apos;s own machine (zero cloud GPU bill for BOK).</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
