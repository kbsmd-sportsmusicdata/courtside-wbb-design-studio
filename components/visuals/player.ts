export type Half = {min: number; pts: number; reb: number; ast: number; stl: number; blk: number; tov: number;
  fga: number; fta: number; ts_pct: number | null; score: Record<string, number | null>};
export type Player = {
  id: string; name: string; team_id: string; teamName: string; position: string; photo: string | null;
  chips: {stl: number | null; blk: number | null; ast: number | null} | null | 'hidden';
  netRating: number | null; onOff: number | null; usage: number | null; ts: number | null;
  scores: Record<string, number | null> | null | 'hidden';
  side: number; alternateColor: string | null; gameScore: number | null;
  halves: {h1: Half | null; h2: Half | null} | null;
  counts: Record<'pts' | 'reb' | 'ast' | 'stl' | 'blk' | 'tov' | 'rimMade' | 'rimAtt' | 'cornerMade' | 'cornerAtt' | 'badPass', number | null>;
};
export type PlayerData = {players: Player[]; scoresStarted: boolean; secondHalfStarted: boolean; lineupsClean: boolean; minutesNeeded: number};
/** The screen says which player is picked. */
export type PlayerProps = {data: PlayerData | null; playerId: string; updating?: boolean};

/** With nobody picked yet, the first player. A pick that isn't in this data shows no one else in its place. */
export const picked = (data: PlayerData, playerId: string): Player | undefined =>
  playerId ? data.players.find(player => player.id === playerId) : data.players[0];
