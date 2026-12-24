export function number(value) {
  return Number.isFinite(value) ? String(Number(value.toFixed(1))) : '—';
}

export function percent(fraction) {
  return Number.isFinite(fraction) ? `${number(fraction * 100)}%` : '—';
}

/** Whole-number shares, for the shot diet's `Rim 50%` labels. */
export function wholePercent(fraction) {
  return Number.isFinite(fraction) ? `${Math.round(fraction * 100)}%` : '—';
}

export function rateNumber(value) {
  return Number.isFinite(value) ? value.toFixed(2).replace(/\.00$/, '') : '—';
}

export function winProbabilityPercent(fraction, final = false) {
  if (!Number.isFinite(fraction)) return '—';
  const whole = Math.round(fraction * 100);
  if (!final && whole === 100) return '>99%';
  if (!final && whole === 0) return '<1%';
  return `${whole}%`;
}
