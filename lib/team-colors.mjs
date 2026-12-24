import tokens from '../design/tokens.json' with { type: 'json' };

const WHITE = [255, 255, 255];
const BLACK = [0, 0, 0];
const LIGHT = { background: WHITE, navy: [27, 58, 82], neutral: [79, 109, 122], homeNeutral: [136, 107, 84] };
const booth = tokens.color.booth;
const DARK = { background: rgb(booth.page.value), navy: rgb(booth.page.value), neutral: rgb(booth['team-neutral'].value), homeNeutral: rgb('#6B7584') };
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

function brightenBooth(color, background = DARK.background) {
  if (!color) return null;
  if (contrast(color, background) >= 3) return color;
  const min = Math.min(...color), max = Math.max(...color);
  const lightness = (max + min) / 510;
  const span = max - min;
  const saturation = span ? span / (255 * (1 - Math.abs(2 * lightness - 1))) : 0;
  for (let level = Math.min(lightness + .05, .85); level > lightness; level = Math.min(level + .05, .85)) {
    const chroma = saturation * (1 - Math.abs(2 * level - 1));
    const candidate = color.map(channel => Math.round(255 * (level + (span ? (channel - min) / span - .5 : 0) * chroma)));
    if (contrast(candidate, background) >= 3) return candidate;
    if (level === .85) break;
  }
  return null;
}

function alternateColor(value, surface) {
  const color = rgb(value);
  if (surface === DARK && color && (hex(color) === '#000000' || hex(color) === '#FFFFFF')) return null;
  return color;
}

function chooseColor(primary, alternate, surface) {
  return surface === DARK
    ? brightenBooth(primary) || brightenBooth(alternate) || surface.neutral
    : primary || alternate || surface.neutral;
}

function palette(color, surface) {
  const navyContrast = contrast(color, surface.navy);
  const whiteContrast = contrast(color, WHITE);
  let ink = whiteContrast >= navyContrast ? WHITE : surface.navy;
  if (Math.max(whiteContrast, navyContrast) < 4.5) ink = BLACK;
  const mark = surface === LIGHT ? fitContrast(color, WHITE, BLACK) : brightenBooth(color, rgb(booth.surface.value)) || surface.neutral;
  return { color: hex(color), ink: hex(ink), mark: hex(mark), tint: 'rgb(' + mix(color, WHITE, 0.86).join(',') + ')' };
}

export function singleTeamColors(primary, alternate, surface = 'light') {
  const card = surface === 'dark' ? DARK : LIGHT;
  return palette(chooseColor(rgb(primary), alternateColor(alternate, card), card), card);
}

export function resolveTeamColors(inputs, surface = 'light') {
  const card = surface === 'dark' ? DARK : LIGHT;
  const awayAlt = alternateColor(inputs.awayAlt, card);
  const homeAlt = alternateColor(inputs.homeAlt, card);
  const homePrimary = rgb(inputs.home);
  let away = chooseColor(rgb(inputs.away), awayAlt, card);
  const homeFeed = homePrimary || homeAlt;
  let home = chooseColor(homePrimary, homeAlt, card);
  const gap = deltaE(away, home);
  let swapped = null;
  if (gap < MIN_GAP) {
    const awayCandidate = card === DARK ? brightenBooth(awayAlt) : awayAlt;
    const homeCandidate = card === DARK ? brightenBooth(homeAlt) : homeAlt;
    const distinct = (candidate, opponent) => candidate && deltaE(candidate, opponent) >= MIN_GAP && contrast(candidate, card.background) >= 1.5;
    if (distinct(awayCandidate, home)) {
      away = awayCandidate;
      swapped = 'away';
    } else if (distinct(homeCandidate, away)) {
      home = homeCandidate;
      swapped = 'home';
    } else {
      away = card.neutral;
      if (!homeFeed) home = chooseColor(card.homeNeutral, null, card);
      swapped = 'neutral';
    }
  }
  return { away: palette(away, card), home: palette(home, card), swapped, gap: Math.round(gap) };
}

/** A team color moved far enough toward white or black to be read as small text (4.5:1). */
export function readableText(value, surface = 'light') {
  const background = surface === 'dark' ? rgb(booth.surface.value) : WHITE;
  const toward = surface === 'dark' ? WHITE : BLACK;
  const color = rgb(value) ?? toward;
  for (let step = 0; step <= 20; step++) {
    const candidate = mix(color, toward, step / 20);
    if (contrast(candidate, background) >= 4.5) return hex(candidate);
  }
  return hex(toward);
}
