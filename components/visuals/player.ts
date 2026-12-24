export type Player = {
  id: string; name: string; team_id: string; teamName: string; position: string; photo: string | null;
  chips: {stl: number | null; blk: number | null; ast: number | null} | null | 'hidden';
  netRating: number | null; onOff: number | null; usage: number | null; ts: number | null;
  scores: Record<string, number | null> | null | 'hidden';
};
export type PlayerData = {players: Player[]; scoresStarted: boolean};
/** The screen says which player is picked. */
export type PlayerProps = {data: PlayerData | null; playerId: string; updating?: boolean};

export const picked = (data: PlayerData, playerId: string): Player | undefined =>
  data.players.find(player => player.id === playerId) ?? data.players[0];
