"use client";
import { useState } from 'react';
import type { CSSProperties } from 'react';
import { NEUTRAL_TEAM_ACCENT } from '../lib/team-branding.mjs';

export type TeamBrand = { logo: string | null; accent: string; color: string; ink: string; mark?: string };
export type TeamBranding = ReadonlyMap<string, TeamBrand>;
export type BrandableTeam = { team_id: string; team: string; shortName: string };

export function accentStyle(brand?: TeamBrand): CSSProperties {
  return { '--team-accent': brand?.accent ?? NEUTRAL_TEAM_ACCENT } as CSSProperties;
}

export function TeamMark({ team, brand, compact = false }: { team: BrandableTeam; brand?: TeamBrand; compact?: boolean }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const logo = brand?.logo;
  const initials = (team.team || team.shortName || '?').slice(0, 4);

  return <span className={`team-mark${compact ? ' compact' : ''}`} style={accentStyle(brand)} aria-hidden="true">
    {logo && logo !== failedUrl
      ? <img src={logo} alt="" width={compact ? 18 : 32} height={compact ? 18 : 32}
          loading={compact ? 'lazy' : 'eager'} decoding="async" referrerPolicy="no-referrer" onError={() => setFailedUrl(logo)} />
      : <span className="team-mark-initials">{initials}</span>}
  </span>;
}
