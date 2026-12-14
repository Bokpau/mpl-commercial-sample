export function fmtClock(sec) {
  if (sec === null || sec === undefined) return '--:--';
  const s = Math.max(0, Math.round(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function fmtDur(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function fmtInt(n) {
  return Number(n).toLocaleString('en-US');
}

export function fmtSigned(n) {
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmtInt(Math.abs(n))}`;
}

/** Compact gold for axes: 0 / 2.5K / 10K */
export function fmtCompact(n) {
  const a = Math.abs(n);
  const sign = n < 0 ? '−' : n > 0 ? '+' : '';
  if (a >= 1000) return `${sign}${(a / 1000).toFixed(a % 1000 === 0 ? 0 : 1)}K`;
  return `${sign}${a}`;
}
