type Model = {players: {id: string; athlete_id: string | number}[]};

// The app knows a player as team and athlete together; the visuals know the athlete alone.
export const visualPlayerId = (model: Model, id: string) => {
  const player = model.players.find(item => item.id === id);
  return player ? String(player.athlete_id) : id;
};
export const appPlayerId = (model: Model, athleteId: string | number) =>
  model.players.find(item => String(item.athlete_id) === String(athleteId))?.id ?? String(athleteId);
