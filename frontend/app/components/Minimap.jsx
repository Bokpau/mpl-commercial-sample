'use client';

/**
 * Schematic 2D Land of Dawn (0-100 coordinates; blue base bottom-left, red base top-right).
 * players: [{ slot, side, ign, x, y, alive, hp, hp_max }]
 */
export default function Minimap({ players = [], showNames = true, label = '2D per-second minimap', className = 'map-svg' }) {
  return (
    <svg viewBox="0 0 100 100" className={className} role="img" aria-label={label}>
      <rect x="0" y="0" width="100" height="100" fill="#101722" />
      <line x1="10" y1="90" x2="90" y2="10" stroke="#1f2d40" strokeWidth="5" />
      <polyline points="12,88 12,12 88,12" fill="none" stroke="#1b2638" strokeWidth="4" />
      <polyline points="12,88 88,88 88,12" fill="none" stroke="#1b2638" strokeWidth="4" />
      <line x1="20" y1="20" x2="80" y2="80" stroke="#163047" strokeWidth="4" strokeDasharray="3 2" />
      <rect x="6" y="84" width="10" height="10" fill="#1d4ed8" stroke="#60a5fa" strokeWidth="0.8" />
      <rect x="84" y="6" width="10" height="10" fill="#991b1b" stroke="#f87171" strokeWidth="0.8" />
      <circle cx="37" cy="37" r="3.5" fill="none" stroke="#38bdf8" strokeWidth="0.7" />
      <text x="37" y="43.5" textAnchor="middle" fill="#6b7a90" fontSize="2.6" fontFamily="monospace">TURTLE</text>
      <circle cx="63" cy="63" r="3.5" fill="none" stroke="#ffd700" strokeWidth="0.7" />
      <text x="63" y="69.5" textAnchor="middle" fill="#6b7a90" fontSize="2.6" fontFamily="monospace">LORD</text>
      {players.map((u) => {
        const color = u.side === 'blue' ? 'var(--side-blue)' : 'var(--side-red)';
        const hpPct = u.hp_max ? Math.max(0, Math.min(1, u.hp / u.hp_max)) : 1;
        return (
          <g key={u.slot} opacity={u.alive === 0 ? 0.35 : 1}>
            {/* 2px-equivalent surface ring keeps overlapping dots legible */}
            <circle cx={u.x} cy={u.y} r="2.9" fill={color} stroke="#101722" strokeWidth="0.8" />
            {u.alive !== 0 && u.hp_max ? (
              <>
                <rect x={u.x - 3} y={u.y + 3.4} width="6" height="0.9" fill="#2a3446" />
                <rect x={u.x - 3} y={u.y + 3.4} width={6 * hpPct} height="0.9" fill="#2bd49b" />
              </>
            ) : null}
            {showNames && (
              <text x={u.x} y={u.y - 4} textAnchor="middle" fill="#eef0f7" fontSize="2.8" fontFamily="monospace">
                {u.alive === 0 ? `✕ ${u.ign}` : u.ign}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
