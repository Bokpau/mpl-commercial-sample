'use client';

import { useMemo, useRef, useState } from 'react';
import { fmtClock, fmtCompact, fmtInt, fmtSigned } from '../lib/format';

const STEPS = [500, 1000, 2000, 2500, 5000, 10000, 20000];

function niceMax(maxAbs) {
  const target = Math.max(maxAbs, 1000) / 2;
  const step = STEPS.find((s) => s >= target) || STEPS[STEPS.length - 1];
  return { step, max: Math.ceil(Math.max(maxAbs, 1) / step) * step };
}

/**
 * Diverging gold-difference line (one axis, blue side above zero, red side below).
 * points: [{ t, gold_diff }]  gold_diff = blue team gold - red team gold
 */
export default function GoldChart({
  points = [],
  duration,
  blueCode = 'Blue',
  redCode = 'Red',
  interactive = true,
  showLegend = true,
  showTable = true,
  height = 220,
  width = 720,
  title = 'Gold difference'
}) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const svgRef = useRef(null);
  const uid = useMemo(() => Math.random().toString(36).slice(2, 8), []);

  const padL = 52;
  const padR = 64;
  const padT = 12;
  const padB = 26;
  const W = width;
  const H = height;
  const dom = Math.max(duration || 0, points.length ? points[points.length - 1].t : 0, 60);
  const maxAbs = points.reduce((m, p) => Math.max(m, Math.abs(p.gold_diff)), 0);
  const { step, max } = niceMax(maxAbs);
  const x = (t) => padL + (t / dom) * (W - padL - padR);
  const y = (v) => padT + ((max - v) / (2 * max)) * (H - padT - padB);
  const y0 = y(0);

  const linePath = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.gold_diff).toFixed(1)}`).join('');
  const areaPath = points.length
    ? `${linePath}L${x(points[points.length - 1].t).toFixed(1)},${y0.toFixed(1)}L${x(points[0].t).toFixed(1)},${y0.toFixed(1)}Z`
    : '';
  const ticks = [];
  for (let v = -max; v <= max; v += step) ticks.push(v);
  const xTicks = [];
  const xStep = dom > 900 ? 300 : 180;
  for (let t = 0; t <= dom; t += xStep) xTicks.push(t);

  const last = points[points.length - 1];
  const hover = hoverIdx !== null ? points[hoverIdx] : null;

  function onMove(e) {
    if (!interactive || !points.length) return;
    const rect = svgRef.current.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const t = ((px - padL) / (W - padL - padR)) * dom;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(points[i].t - t) < Math.abs(points[best].t - t)) best = i;
    setHoverIdx(best);
  }
  function onKey(e) {
    if (!points.length) return;
    if (e.key === 'ArrowRight') setHoverIdx((i) => Math.min(points.length - 1, (i ?? -1) + 1));
    else if (e.key === 'ArrowLeft') setHoverIdx((i) => Math.max(0, (i ?? points.length) - 1));
    else if (e.key === 'Escape') setHoverIdx(null);
  }
  const leader = (v) => (v > 0 ? `${blueCode} ahead` : v < 0 ? `${redCode} ahead` : 'Even');

  return (
    <figure className="viz-root" style={{ margin: 0 }}>
      {showLegend && (
        <figcaption className="viz-legend">
          <span className="viz-legend-item"><span className="viz-key viz-key-blue" aria-hidden="true" />{blueCode} ahead (blue side)</span>
          <span className="viz-legend-item"><span className="viz-key viz-key-red" aria-hidden="true" />{redCode} ahead (red side)</span>
        </figcaption>
      )}
      <div className="viz-plot" style={{ position: 'relative' }}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          width="100%"
          role="img"
          aria-label={`${title}: ${last ? `${leader(last.gold_diff)} by ${fmtInt(Math.abs(last.gold_diff))} gold at ${fmtClock(last.t)}` : 'no data'}`}
          tabIndex={interactive ? 0 : -1}
          onPointerMove={onMove}
          onPointerLeave={() => setHoverIdx(null)}
          onKeyDown={interactive ? onKey : undefined}
          onBlur={() => setHoverIdx(null)}
          style={{ display: 'block', outlineOffset: 2 }}
        >
          <defs>
            <clipPath id={`above-${uid}`}><rect x="0" y="0" width={W} height={y0} /></clipPath>
            <clipPath id={`below-${uid}`}><rect x="0" y={y0} width={W} height={H - y0} /></clipPath>
          </defs>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={padL} x2={W - padR} y1={y(v)} y2={y(v)} stroke={v === 0 ? 'var(--viz-baseline)' : 'var(--viz-grid)'} strokeWidth="1" />
              <text x={padL - 8} y={y(v) + 4} textAnchor="end" className="viz-tick">{fmtCompact(v)}</text>
            </g>
          ))}
          {xTicks.map((t) => (
            <text key={t} x={x(t)} y={H - 8} textAnchor="middle" className="viz-tick">{fmtClock(t)}</text>
          ))}
          {points.length > 1 && (
            <>
              <path d={areaPath} fill="var(--side-blue)" fillOpacity="0.12" clipPath={`url(#above-${uid})`} />
              <path d={areaPath} fill="var(--side-red)" fillOpacity="0.12" clipPath={`url(#below-${uid})`} />
              <path d={linePath} fill="none" stroke="var(--side-blue)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" clipPath={`url(#above-${uid})`} />
              <path d={linePath} fill="none" stroke="var(--side-red)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" clipPath={`url(#below-${uid})`} />
            </>
          )}
          {last && (
            <g>
              <circle cx={x(last.t)} cy={y(last.gold_diff)} r="4" fill={last.gold_diff >= 0 ? 'var(--side-blue)' : 'var(--side-red)'} stroke="var(--surface)" strokeWidth="2" />
              <text x={x(last.t) + 8} y={y(last.gold_diff) + 4} className="viz-end-label">{fmtSigned(last.gold_diff)}</text>
            </g>
          )}
          {hover && (
            <g pointerEvents="none">
              <line x1={x(hover.t)} x2={x(hover.t)} y1={padT} y2={H - padB} stroke="var(--muted)" strokeWidth="1" />
              <circle cx={x(hover.t)} cy={y(hover.gold_diff)} r="4" fill={hover.gold_diff >= 0 ? 'var(--side-blue)' : 'var(--side-red)'} stroke="var(--surface)" strokeWidth="2" />
            </g>
          )}
        </svg>
        {hover && (
          <div
            className="viz-tooltip"
            role="status"
            style={{ left: `${(x(hover.t) / W) * 100}%`, transform: x(hover.t) > W * 0.7 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)' }}
          >
            <div className="viz-tooltip-time">{fmtClock(hover.t)}</div>
            <div className="viz-tooltip-row">
              <span className={`viz-line-key ${hover.gold_diff >= 0 ? 'viz-key-blue' : 'viz-key-red'}`} aria-hidden="true" />
              <strong>{fmtInt(Math.abs(hover.gold_diff))}</strong>
              <span className="viz-tooltip-label">{leader(hover.gold_diff)}</span>
            </div>
          </div>
        )}
      </div>
      {showTable && points.length > 0 && (
        <details className="viz-table-toggle">
          <summary>Show as table</summary>
          <div className="table-wrapper" tabIndex={0} role="region" aria-label={`${title} table`} style={{ maxBlockSize: 240 }}>
            <table className="stats-table">
              <thead>
                <tr>
                  <th className="align-r">Time</th>
                  <th className="align-r">Gold diff</th>
                  <th className="align-l">Leader</th>
                </tr>
              </thead>
              <tbody>
                {points.filter((p, i) => p.t % 60 === 0 || i === points.length - 1).map((p) => (
                  <tr key={p.t}>
                    <td className="align-r">{fmtClock(p.t)}</td>
                    <td className="align-r">{fmtInt(Math.abs(p.gold_diff))}</td>
                    <td className="align-l">{leader(p.gold_diff)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </figure>
  );
}
