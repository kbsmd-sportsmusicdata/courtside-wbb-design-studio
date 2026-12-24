// Draws a share image for the lead tracker or margin breakdown (handoff B3) at its exact pixel size.
// It draws from the same data as the screen; it never copies the live layout.
import tokens from '../design/tokens.json' with { type: 'json' };
import { periodEnd, periodName } from './game-flow.mjs';
import { trackerPlot, trackerTiles } from './tracker-view.mjs';
import { methodLine } from './margin-parts.mjs';
import { readableText, singleTeamColors } from './team-colors.mjs';

export const EXPORT_SIZES = Object.freeze([
  {key: '16x9', label: '16:9 · 1920×1080', width: 1920, height: 1080},
  {key: '9x16', label: '9:16 · 1080×1920', width: 1080, height: 1920},
  {key: '1x1', label: '1:1 · 1080×1080', width: 1080, height: 1080},
  {key: '4x5', label: '4:5 · 1080×1350', width: 1080, height: 1350},
  {key: 'lower', label: 'Lower third · 1920×300, transparent', width: 1920, height: 300},
]);
export const SOURCE = 'Source: ESPN · Courtside / WBB';
const {booth, light} = tokens.color;
const INK = booth.text.value, MUTED = booth['text-muted'].value, GOLD = light.accent.value;
const BACK = booth.page.value, CARD = booth.surface.value, LINE = booth.border.value, WHITE = light.surface.value;

export function exportState(status, {through} = {}) {
  if (through) return `Through ${periodName(through)}`;
  if (status.state === 'post') return 'Final';
  if (status.name === 'STATUS_HALFTIME') return 'Halftime';
  return `${periodName(status.period)} · ${status.clock}`;
}

/** Team records as the image needs them, in dark-surface colors. Logos are loaded at export time. */
export function exportTeams(teams, context, branding) {
  return teams.map(team => {
    const brand = branding.get(team.team_id), color = singleTeamColors(brand?.color, null, 'dark').color;
    return {team_id: team.team_id, team: team.team, shortName: team.shortName, home_away: team.home_away,
      school: context.get(team.team_id)?.school, conference: context.get(team.team_id)?.conference,
      score: team.ppg ?? team.pts, largest_lead: team.largest_lead, lead_changes: team.lead_changes,
      color, text: readableText(color, 'dark'), logoUrl: brand?.logo ?? null, logo: null};
  });
}

/** A typed headline lasts while the suggestion and period it was written for do; the live clock may move. */
export function editedHeadline(typed, spec) {
  return typed && typed.key === headlineKey(spec) ? typed.text : spec.headline;
}
const headlineKey = spec => JSON.stringify([spec.headline, spec.state.split(' · ')[0]]);
editedHeadline.keep = (text, spec) => ({text, key: headlineKey(spec)});

export function exportDate(date) {
  const value = new Date(date);
  return Number.isNaN(value.getTime()) ? '' : new Intl.DateTimeFormat('en-US',
    {weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York'}).format(value);
}

const font = (weight, size, family = 'Inter') => `${weight} ${size}px ${family}, sans-serif`;

// Writes one line, shrinking it until it fits.
function write(ctx, text, x, y, {weight = 500, size = 16, family, color = INK, align = 'left', max} = {}) {
  let px = size;
  ctx.font = font(weight, px, family);
  while (max && px > 8 && ctx.measureText(text).width > max) ctx.font = font(weight, --px, family);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
  return ctx.measureText(text).width;
}

function lines(ctx, text, width) {
  const out = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const joined = out.length ? `${out.at(-1)} ${word}` : word;
    if (out.length && ctx.measureText(joined).width <= width) out[out.length - 1] = joined;
    else out.push(word);
  }
  return out;
}

// The largest size at which the headline fits in the given number of lines.
function headline(ctx, text, x, y, width, size, most) {
  let px = size, rows;
  do {
    ctx.font = font(700, px, 'Oswald');
    rows = lines(ctx, text.toUpperCase(), width);
  } while ((rows.length > most || rows.some(row => ctx.measureText(row).width > width)) && --px > 14);
  rows.forEach((row, i) => write(ctx, row, x, y + px + i * px * 1.14, {weight: 700, size: px, family: 'Oswald', max: width}));
  return y + rows.length * px * 1.14 + px * .2;
}

function box(ctx, x, y, width, height, color, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
  ctx.globalAlpha = 1;
}

function mark(ctx, team, x, y, size) {
  box(ctx, x, y, size, size, WHITE);
  if (team.logo) ctx.drawImage(team.logo, x + 3, y + 3, size - 6, size - 6);
  else write(ctx, team.team, x + size / 2, y + size / 2 + size * .11, {weight: 800, size: size * .3, color: BACK, align: 'center', max: size - 6});
}

// Color bar, logo, name, side and score. Returns the width used.
function teamBlock(ctx, team, x, y, width) {
  box(ctx, x, y, 10, 64, team.color);
  mark(ctx, team, x + 24, y + 4, 56);
  const left = x + 94, room = width - 94 - 96;
  const name = write(ctx, (team.school || team.shortName).toUpperCase(), left, y + 32, {weight: 700, size: 30, family: 'Oswald', max: room});
  const sub = write(ctx, [team.home_away === 'home' ? 'HOME' : 'AWAY', team.conference?.toUpperCase()].filter(Boolean).join(' · '),
    left, y + 56, {weight: 600, size: 15, family: 'Montserrat', color: MUTED, max: room});
  const at = left + Math.max(name, sub) + 18;
  const score = write(ctx, String(team.score), at, y + 54, {weight: 800, size: 54, family: 'Montserrat'});
  return at + score - x;
}

function chip(ctx, text, x, y) {
  ctx.font = font(700, 16, 'Montserrat');
  const width = ctx.measureText(text.toUpperCase()).width + 28;
  box(ctx, x, y, width, 30, INK, .12);
  write(ctx, text.toUpperCase(), x + 14, y + 21, {weight: 700, size: 16, family: 'Montserrat'});
  return width;
}

const sides = teams => [teams.find(team => team.home_away === 'away'), teams.find(team => team.home_away === 'home')];

function chart(ctx, {series, teams}, x, y, width, height, {small = false} = {}) {
  const [away, home] = sides(teams);
  const view = trackerPlot(series, teams, {room: .3});
  if (!view) return;
  const pad = small ? {left: 6, right: 6, top: 6, bottom: 6} : {left: 66, right: 20, top: 34, bottom: 34};
  const inner = {width: width - pad.left - pad.right, height: height - pad.top - pad.bottom};
  const px = t => x + pad.left + t / view.end * inner.width;
  const py = margin => y + pad.top + (view.top - margin) / (view.top + view.bottom) * inner.height;
  const top = y + pad.top, zero = py(0);
  if (!small) {
    for (const value of view.grid) {
      box(ctx, x + pad.left, py(value), inner.width, value ? 1 : 2, value ? LINE : MUTED);
      write(ctx, value ? `+${Math.abs(value)}` : '0', x + pad.left - 10, py(value) + 5, {size: 16, color: MUTED, align: 'right'});
    }
    for (let i = 0; i < series.periods; i++) {
      const from = i ? periodEnd(i) : 0;
      box(ctx, px(periodEnd(i + 1)), top, 1, inner.height, LINE);
      write(ctx, periodName(i + 1), px((from + periodEnd(i + 1)) / 2), top + inner.height + 28, {weight: 700, size: 17, family: 'Montserrat', color: MUTED, align: 'center'});
    }
    for (let at = top; at < top + inner.height; at += 12) box(ctx, px(1200), at, 1, 6, MUTED);
    view.stats.runs.forEach((run, i) => {
      const team = run.team_id === home.team_id ? home : away;
      box(ctx, px(run.from.t), top, Math.max(2, px(run.to.t) - px(run.from.t)), inner.height, team.color, .18);
      write(ctx, `${team.team} ${run.points}–0`, (px(run.from.t) + px(run.to.t)) / 2, top + inner.height - 10 - (i % 2) * 24,
        {weight: 700, size: 18, family: 'Montserrat', color: team.text ?? INK, align: 'center'});
    });
  } else box(ctx, x + pad.left, zero, inner.width, 1, MUTED);

  const trace = () => {
    series.points.forEach((point, i) => {
      if (!i) return ctx.moveTo(px(point.t), zero);
      ctx.lineTo(px(point.t), py(series.points[i - 1].home - series.points[i - 1].away));
      ctx.lineTo(px(point.t), py(point.home - point.away));
    });
    ctx.lineTo(px(series.through), py(view.endMargin));
  };
  for (const [team, from, tall] of [[home, y, zero - y], [away, zero, y + height - zero]]) {
    ctx.save();
    ctx.beginPath(); ctx.rect(x, from, width, tall); ctx.clip();
    ctx.beginPath(); trace(); ctx.lineTo(px(series.through), zero); ctx.closePath();
    ctx.globalAlpha = .35; ctx.fillStyle = team.color; ctx.fill(); ctx.globalAlpha = 1;
    ctx.beginPath(); trace(); ctx.strokeStyle = team.color; ctx.lineWidth = small ? 3 : 4; ctx.stroke();
    ctx.restore();
  }
  if (small) return;

  write(ctx, `${home.team} lead ↑`, x + pad.left + 8, top + 20, {weight: 700, size: 17, family: 'Montserrat', color: home.text ?? INK});
  write(ctx, `${away.team} lead ↓${view.low ? '' : ' (never happened)'}`, x + pad.left + 8, top + inner.height - 60,
    {weight: 700, size: 17, family: 'Montserrat', color: away.text ?? INK});
  const dot = (t, margin) => {
    ctx.beginPath(); ctx.arc(px(t), py(margin), 7, 0, Math.PI * 2); ctx.fillStyle = GOLD; ctx.fill();
  };
  // A callout sits on whichever side of its dot has room.
  const callout = (item, text, dy) => {
    dot(item.t, item.margin);
    ctx.font = font(700, 18);
    const fits = px(item.t) + 14 + ctx.measureText(text).width <= x + width - pad.right;
    const at = [text, px(item.t) + (fits ? 14 : -14), py(item.margin) + dy];
    // A dark edge keeps the words readable where they cross the zero line or the fill.
    ctx.textAlign = fits ? 'left' : 'right';
    ctx.strokeStyle = BACK; ctx.lineWidth = 6; ctx.strokeText(...at);
    write(ctx, ...at, {weight: 700, size: 18, align: fits ? 'left' : 'right'});
  };
  if (view.largest) callout(view.largest, view.largest.text, view.largest.margin > 0 ? -12 : 28);
  if (view.closest) callout(view.closest, view.closest.text, 32);
  dot(series.through, view.endMargin);
  write(ctx, view.endLabel, x + width - pad.right, y + 20, {weight: 700, size: 18, align: 'right'});
}

function tracker(ctx, spec, x, y, width, height) {
  const tiles = Object.values(trackerTiles(spec.series, spec.teams));
  const perRow = width > 1200 ? tiles.length : 2;
  const rows = tiles.length ? Math.ceil(tiles.length / perRow) : 0, tall = 96, gap = 14;
  const tileSpace = rows * (tall + gap);
  chart(ctx, spec, x, y, width, height - tileSpace - 10);
  const each = (width - gap * (perRow - 1)) / Math.max(1, perRow);
  tiles.forEach(([value, label], i) => {
    const left = x + (i % perRow) * (each + gap), top = y + height - tileSpace + gap + Math.floor(i / perRow) * (tall + gap);
    box(ctx, left, top, each, tall, CARD);
    write(ctx, value, left + 18, top + 48, {weight: 800, size: 36, family: 'Montserrat', max: each - 36});
    write(ctx, label.toUpperCase(), left + 18, top + 76, {weight: 600, size: 15, family: 'Montserrat', color: MUTED, max: each - 36});
  });
}

const signed = value => value < 0 ? `−${-value}` : `+${value}`;

function margin(ctx, spec, x, y, width, height) {
  const {breakdown} = spec, [away, home] = sides(spec.teams);
  const colorOf = id => (id === home.team_id ? home : away);
  const center = x + width / 2;
  const netTall = 62, methodSize = 14;
  ctx.font = font(400, methodSize);
  const method = lines(ctx, methodLine(breakdown), width);
  const row = Math.min(150, (height - 34 - netTall - 26 - method.length * 20) / breakdown.parts.length);
  write(ctx, `← POINTS TO ${away.team}`, x, y + 20, {weight: 700, size: 18, family: 'Montserrat', color: away.text ?? INK});
  write(ctx, `POINTS TO ${home.team} →`, x + width, y + 20, {weight: 700, size: 18, family: 'Montserrat', color: home.text ?? INK, align: 'right'});
  const most = Math.max(1, ...breakdown.parts.map(part => Math.abs(part.shown)));
  const bar = row * .5, scale = width * .44 / most;
  breakdown.parts.forEach((part, i) => {
    const top = y + 34 + i * row, team = colorOf(part.team_id);
    const length = Math.max(3, Math.abs(part.shown) * scale), toHome = part.team_id === home.team_id;
    box(ctx, center - 1, top, 2, bar + 8, MUTED);
    box(ctx, toHome ? center + 1 : center - 1 - length, top + 4, length, bar, team.color);
    const value = part.shown ? signed(toHome ? Math.abs(part.shown) : -Math.abs(part.shown)) : '0';
    const inside = length > 70;
    write(ctx, value, toHome ? center + (inside ? length - 10 : length + 12) : center - (inside ? length - 10 : length + 12),
      top + 4 + bar / 2 + 9, {weight: 800, size: Math.min(26, bar * .7), family: 'Montserrat', align: toHome === inside ? 'right' : 'left'});
    const base = top + 4 + bar + Math.min(30, row * .3);
    const label = write(ctx, part.label, x, base, {weight: 700, size: 20, family: 'Montserrat', max: width * .3});
    write(ctx, ` · ${part.team}`, x + label, base, {weight: 700, size: 20, family: 'Montserrat', color: team.text ?? INK});
    write(ctx, part.detail, x + width, base, {size: 17, color: MUTED, align: 'right', max: width * .55});
  });
  const net = y + 34 + breakdown.parts.length * row + 6;
  const leader = breakdown.margin < 0 ? away : home, other = leader === home ? away : home;
  box(ctx, x, net, width, netTall, CARD);
  box(ctx, x, net, 6, netTall, leader.color);
  write(ctx, breakdown.margin ? `Net: ${leader.team} +${Math.abs(breakdown.margin)}` : 'Net: tied', x + 26, net + 40, {weight: 800, size: 24, family: 'Montserrat'});
  const sum = breakdown.parts.map((part, i) => {
    const value = part.shown * (breakdown.margin < 0 ? -1 : 1);
    return `${i ? (value < 0 ? ' − ' : ' + ') : (value < 0 ? '−' : '')}${Math.abs(value)}`;
  }).join('');
  write(ctx, `${sum} = ${Math.abs(breakdown.margin)} · matches the ${spec.state === 'Final' ? 'final' : 'score'}, ${leader.score}–${other.score}`,
    x + width - 20, net + 39, {size: 17, color: MUTED, align: 'right', max: width - 300});
  method.forEach((text, i) => write(ctx, text, x, net + netTall + 26 + i * 20, {size: methodSize, color: MUTED, max: width}));
}

// The strip for a stream overlay: teams and score, the headline, and a small chart.
function lowerThird(ctx, spec, width, height) {
  ctx.clearRect(0, 0, width, height);
  const [away, home] = sides(spec.teams);
  box(ctx, 24, 16, width - 48, height - 32, BACK, .96);
  box(ctx, 24, 16, width - 48, 6, GOLD);
  [away, home].forEach((team, i) => teamBlock(ctx, team, 48, 40 + i * 80, 520));
  chip(ctx, spec.state, 48, 206);
  const textLeft = 610, textWidth = 660;
  headline(ctx, spec.headline, textLeft, 38, textWidth, 38, 3);
  const plot = {x: 1310, y: 40, width: 562, height: 180};
  if (spec.kind === 'tracker') chart(ctx, spec, plot.x, plot.y, plot.width, plot.height, {small: true});
  else spec.breakdown.parts.forEach((part, i) => {
    const top = plot.y + i * 36, team = part.team_id === home.team_id ? home : away;
    write(ctx, part.label, plot.x + 210, top + 22, {weight: 600, size: 18, align: 'right', max: 210});
    const length = Math.max(3, Math.abs(part.shown) / Math.max(1, ...spec.breakdown.parts.map(entry => Math.abs(entry.shown))) * 250);
    box(ctx, plot.x + 226, top + 4, length, 24, team.color);
    write(ctx, `+${Math.abs(part.shown)} ${part.team}`, plot.x + 236 + length, top + 22, {weight: 700, size: 17, max: plot.width - 236 - length});
  });
  write(ctx, `${spec.date} · ${SOURCE}`, textLeft, height - 36, {size: 17, color: MUTED, max: 900});
  write(ctx, spec.handle, width - 48, height - 36, {weight: 700, size: 20, family: 'Montserrat', align: 'right', max: 320});
}

export function drawExport(ctx, spec) {
  const {width, height, key} = spec.size;
  ctx.textBaseline = 'alphabetic';
  if (key === 'lower') return lowerThird(ctx, spec, width, height);
  box(ctx, 0, 0, width, height, BACK);
  box(ctx, 0, 0, width, 8, GOLD);
  const pad = width > 1200 ? 80 : 64, inner = width - pad * 2;
  const [away, home] = sides(spec.teams);
  let y = 68;
  if (height / width > 1.5) {
    teamBlock(ctx, away, pad, y, inner);
    chip(ctx, spec.state, pad, y + 82);
    teamBlock(ctx, home, pad, y + 130, inner);
    y += 224;
  } else {
    const each = (inner - 150) / 2;
    const used = teamBlock(ctx, away, pad, y, each);
    const wide = chip(ctx, spec.state, pad + used + 26, y + 17);
    teamBlock(ctx, home, pad + used + 52 + wide, y, inner - used - 52 - wide);
    y += 84;
  }
  const size = height / width > 1.5 ? 58 : width > 1200 ? 48 : 42;
  const kicker = spec.kind === 'tracker' ? 'LEAD TRACKER · SCORE MARGIN BY GAME CLOCK'
    : spec.breakdown.margin ? `WHERE THE ${Math.abs(spec.breakdown.margin)}-POINT ${spec.state === 'Final' ? 'MARGIN' : 'LEAD'} CAME FROM` : 'WHERE THE POINTS CAME FROM';
  write(ctx, kicker, pad, y + 34, {weight: 700, size: width > 1200 ? 18 : 22, family: 'Montserrat', color: GOLD, max: inner});
  y = headline(ctx, spec.headline, pad, y + 46, Math.min(inner, 1520), size, 3) + 14;
  const foot = height - 76;
  box(ctx, pad, foot, inner, 1, LINE);
  const handle = write(ctx, spec.handle, width - pad, foot + 36, {weight: 700, size: 18, family: 'Montserrat', align: 'right', max: inner * .4});
  write(ctx, `${spec.date} · ${SOURCE}`, pad, foot + 36, {size: 16, color: MUTED, max: inner - handle - 30});
  (spec.kind === 'tracker' ? tracker : margin)(ctx, spec, pad, y, inner, foot - 20 - y);
}
