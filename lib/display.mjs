export function number(value) {
  return Number.isFinite(value) ? String(Number(value.toFixed(1))) : '—';
}

export function percent(fraction) {
  return Number.isFinite(fraction) ? `${number(fraction * 100)}%` : '—';
}

export function rateNumber(value) {
  return Number.isFinite(value) ? value.toFixed(2).replace(/\.00$/, '') : '—';
}
