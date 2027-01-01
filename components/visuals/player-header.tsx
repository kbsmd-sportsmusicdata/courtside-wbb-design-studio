"use client";
import { useState, type ReactNode } from 'react';
import type { TeamBranding } from '../team-branding';
import { number } from '../../lib/display.mjs';
import { initials } from '../../lib/visuals/format.mjs';
import { teamStyle } from './card';
import { visualColors } from './theme';
import { picked, type PlayerProps } from './player';

const POSITIONS: Record<string, string> = {G: 'Guard', F: 'Forward', C: 'Center'};
const CHIPS = [['STL/40', 'stl'], ['BLK/40', 'blk'], ['AST/40', 'ast']] as const;

// Only about half of players have a photo, and a link can be broken.
function Photo({src, name}: {src: string | null; name: string}) {
  const [failed, setFailed] = useState(false);
  // A photo can fail before React is listening, so its state is checked as it mounts.
  const check = (image: HTMLImageElement | null) => { if (image?.complete && !image.naturalWidth) setFailed(true); };
  return <span className="cv-photo">{src && !failed
    // eslint-disable-next-line @next/next/no-img-element
    ? <img ref={check} src={src} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)}/>
    : <b aria-hidden="true">{initials(name)}</b>}</span>;
}

export function PlayerHeader({data, branding, playerId, updating, picker, perForty = true}: PlayerProps & {branding: TeamBranding;
  /** Players leaves the per-40 chips out. */
  perForty?: boolean;
  /** A screen with its own player list puts it inside the header. */
  picker?: ReactNode}) {
  const player = data && picked(data, playerId);
  if (!player) return null;
  const chips = player.chips;
  return <section className="cv-card cv-player" aria-label="Player header" style={{...visualColors, ...teamStyle(branding, player.team_id),
    ['--cv-ink' as string]: branding.get(player.team_id)?.ink ?? 'var(--cv-white)'}}>
    <Photo key={player.photo ?? player.id} src={player.photo} name={player.name}/>
    <div className="cv-who">
      <p className="cv-team">{[player.teamName, POSITIONS[player.position] ?? player.position].filter(Boolean).join(' • ')}</p>
      <h2>{player.name}</h2>
      {perForty && chips !== 'hidden' && <dl className="cv-chips">{CHIPS.map(([label, key]) =>
        <div key={key}><dt>{label}</dt><dd>{number(chips?.[key] ?? null)}</dd></div>)}</dl>}
    </div>
    {picker}
    {updating && <span className="cv-updating" role="status">Updating</span>}
  </section>;
}
