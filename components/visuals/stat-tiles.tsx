import { percent } from '../../lib/display.mjs';
import { signed } from '../../lib/visuals/format.mjs';
import { Card } from './card';
import { picked, type PlayerProps } from './player';

export function StatTiles({data, playerId, updating}: PlayerProps) {
  const player = data && picked(data, playerId);
  if (!player) return null;
  const tiles = [['Net rating', signed(player.netRating)], ['On/Off', signed(player.onOff)],
    ['Usage', percent(player.usage)], ['TS%', percent(player.ts)]];
  return <Card title="This game" updating={updating}>
    <ul className="cv-tiles">{tiles.map(([label, value]) =>
      <li key={label}><b>{value}</b><span>{label}</span></li>)}</ul>
    <p className="cv-note">Net rating and On/Off swing a lot in one game.</p>
  </Card>;
}
