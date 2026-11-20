export const NEUTRAL_TEAM_ACCENT = '#546570';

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

function readableAccent(value) {
  if (typeof value !== 'string' || !/^#?[0-9a-f]{6}$/i.test(value)) return null;
  const hex = value.replace(/^#/, '').toLowerCase();
  const [red, green, blue] = hex.match(/../g).map(channel => {
    const srgb = parseInt(channel, 16) / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  // Keep decorative stripes visible on the score panel and comparison header.
  return luminance <= 0.25 ? `#${hex}` : null;
}

export function brandingByTeam(scoreboardCompetition, summary) {
  const groups = [
    scoreboardCompetition?.competitors,
    summary?.header?.competitions?.[0]?.competitors,
    summary?.boxscore?.teams,
  ];
  const teamsById = new Map();
  for (const group of groups) {
    for (const { team } of group ?? []) {
      if (team?.id == null) continue;
      const id = String(team.id);
      if (!teamsById.has(id)) teamsById.set(id, []);
      teamsById.get(id).push(team);
    }
  }

  const branding = new Map();
  for (const [id, teams] of teamsById) {
    const logo = teams.map(lightSurfaceLogo).find(Boolean) ?? null;
    const colors = [...teams.map(team => team.color), ...teams.map(team => team.alternateColor)];
    const accent = colors.map(readableAccent).find(Boolean) ?? NEUTRAL_TEAM_ACCENT;
    branding.set(id, { logo, accent });
  }
  return branding;
}
