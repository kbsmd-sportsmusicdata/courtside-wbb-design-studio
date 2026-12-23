const WHITE = [255, 255, 255];
const BLACK = [0, 0, 0];
const LIGHT = { background: WHITE, navy: [27, 58, 82], neutral: [79, 109, 122], homeNeutral: [136, 107, 84] };
const DARK = { background: [22, 41, 58], navy: [15, 30, 43], neutral: [201, 213, 219], homeNeutral: [27, 42, 65] };
const MIN_GAP = 20;

export function feedHex(value) {
  return typeof value === 'string' && /^#?[0-9a-f]{6}$/i.test(value)
    ? value.replace(/^#/, '').toUpperCase() : null;
}

function rgb(value) {
  const hex = feedHex(value);
  return hex && hex.match(/../g).map(byte => Number.parseInt(byte, 16));
}

function hex(color) {
  return '#' + color.map(channel => channel.toString(16).padStart(2, '0')).join('').toUpperCase();
}

function linear(channel) {
  const x = channel / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
}

function luminance([r, g, b]) {
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function contrast(first, second) {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

// CIELAB coordinates relative to D65 white, from linear sRGB.
function lab(color) {
  const [r, g, b] = color.map(linear);
  const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

function deltaE(first, second) {
  const [l, a, b] = lab(first);
  const [l2, a2, b2] = lab(second);
  return Math.hypot(l - l2, a - a2, b - b2);
}

function mix(color, toward, amount) {
  return color.map((channel, i) => Math.round(channel + (toward[i] - channel) * amount));
}

function fitContrast(color, background, toward) {
  for (let step = 0; step <= 20; step++) {
    const candidate = mix(color, toward, step / 20);
    if (contrast(candidate, background) >= 3) return candidate;
  }
  return toward;
}

function fit(color, surface) {
  return surface === DARK ? fitContrast(color, surface.background, WHITE) : color;
}

function palette(color, surface) {
  const navyContrast = contrast(color, surface.navy);
  const whiteContrast = contrast(color, WHITE);
  let ink = whiteContrast >= navyContrast ? WHITE : surface.navy;
  if (Math.max(whiteContrast, navyContrast) < 4.5) ink = BLACK;
  const mark = surface === LIGHT ? fitContrast(color, WHITE, BLACK) : color;
  return { color: hex(color), ink: hex(ink), mark: hex(mark), tint: 'rgb(' + mix(color, WHITE, 0.86).join(',') + ')' };
}

export function singleTeamColors(primary, alternate, surface = 'light') {
  const card = surface === 'dark' ? DARK : LIGHT;
  return palette(fit(rgb(primary) || rgb(alternate) || card.neutral, card), card);
}

export function resolveTeamColors(inputs, surface = 'light') {
  const card = surface === 'dark' ? DARK : LIGHT;
  const awayAlt = rgb(inputs.awayAlt);
  const homeAlt = rgb(inputs.homeAlt);
  let away = fit(rgb(inputs.away) || awayAlt || card.neutral, card);
  const homeFeed = rgb(inputs.home) || homeAlt;
  let home = fit(homeFeed || card.neutral, card);
  const gap = deltaE(away, home);
  let swapped = null;
  if (gap < MIN_GAP) {
    const awayCandidate = awayAlt && fit(awayAlt, card);
    const homeCandidate = homeAlt && fit(homeAlt, card);
    const distinct = (candidate, opponent) => candidate && deltaE(candidate, opponent) >= MIN_GAP && contrast(candidate, card.background) >= 1.5;
    if (distinct(awayCandidate, home)) {
      away = awayCandidate;
      swapped = 'away';
    } else if (distinct(homeCandidate, away)) {
      home = homeCandidate;
      swapped = 'home';
    } else {
      away = card.neutral;
      if (!homeFeed) home = fit(card.homeNeutral, card);
      swapped = 'neutral';
    }
  }
  return { away: palette(away, card), home: palette(home, card), swapped, gap: Math.round(gap) };
}
