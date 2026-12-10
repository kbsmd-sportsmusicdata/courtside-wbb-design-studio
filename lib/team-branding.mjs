import { feedHex, resolveTeamColors, singleTeamColors } from './team-colors.mjs';

export const NEUTRAL_TEAM_ACCENT = singleTeamColors(null, null).mark;

function espnLogoUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.origin === 'https://a.espncdn.com' && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function lightSurfaceLogo(team) {
  const variants = Array.isArray(team.logos) ? team.logos : [];
  const defaultLogo = variants.find(logo => logo?.rel?.includes('default'));
  const whiteSurfaceLogo = variants.find(logo => logo?.rel?.includes('primary_logo_on_white_color'));
  return espnLogoUrl(team.logo) ?? espnLogoUrl(defaultLogo?.href) ?? espnLogoUrl(whiteSurfaceLogo?.href);
}

function swapNotice(resolution, away, home) {
  if (!resolution?.swapped) return null;
  if (resolution.swapped === 'neutral' && !resolution.inputs.home && !resolution.inputs.homeAlt) {
    return `${away} and ${home} use distinct neutral colors.`;
  }
  if (resolution.swapped === 'neutral') return `${away} shown in neutral gray: no feed color separates the two teams.`;
  const name = resolution.swapped === 'away' ? away : home;
  const reason = resolution.inputs.away && resolution.inputs.home
    ? 'the feed primaries are too close to tell apart' : 'the available team colors are too close to tell apart';
  return `${name} shown in its secondary color: ${reason}.`;
}

export function matchupBranding(scoreboardCompetition, summary, surface = 'light') {
  const groups = [
    scoreboardCompetition?.competitors,
    summary?.header?.competitions?.[0]?.competitors,
    summary?.boxscore?.teams,
  ];
  const records = new Map();
  const sideIds = { away: null, home: null };
  for (const group of groups) {
    for (const { team, homeAway } of group ?? []) {
      if (team?.id == null) continue;
      const id = String(team.id);
      const record = records.get(id) ?? {};
      record.logo ??= lightSurfaceLogo(team);
      record.primary ??= feedHex(team.color);
      record.secondary ??= feedHex(team.alternateColor);
      record.name ??= team.location || team.shortDisplayName || team.displayName || team.abbreviation || null;
      records.set(id, record);
      if (homeAway === 'away' || homeAway === 'home') sideIds[homeAway] ??= id;
    }
  }

  const away = records.get(sideIds.away);
  const home = records.get(sideIds.home);
  let resolution = null;
  if (away && home && sideIds.away !== sideIds.home) {
    const inputs = { away: away.primary, awayAlt: away.secondary, home: home.primary, homeAlt: home.secondary };
    resolution = { surface, inputs, ...resolveTeamColors(inputs, surface) };
  }

  const byTeam = new Map();
  for (const [id, record] of records) {
    const side = id === sideIds.away ? 'away' : id === sideIds.home ? 'home' : null;
    const colors = (resolution && side && resolution[side]) || singleTeamColors(record.primary, record.secondary, surface);
    byTeam.set(id, { logo: record.logo, ...colors, accent: colors.mark });
  }
  return { byTeam, resolution, notice: swapNotice(resolution, away?.name || 'Away team', home?.name || 'Home team') };
}

export function brandingByTeam(scoreboardCompetition, summary, surface = 'light') {
  return matchupBranding(scoreboardCompetition, summary, surface).byTeam;
}
