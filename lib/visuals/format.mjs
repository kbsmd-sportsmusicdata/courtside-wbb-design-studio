import { number } from '../display.mjs';

/** Net rating and On/Off: `+34`, `-29`, `0`. */
export const signed = value => Number.isFinite(value) && value > 0 ? `+${number(value)}` : number(value);

export const initials = name => String(name ?? '').trim().split(/\s+/)
  .filter((_, i, words) => i === 0 || i === words.length - 1).map(word => word[0] ?? '').join('').toUpperCase();
