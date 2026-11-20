const groupOrder = { starter: 0, bench: 1, dnp: 2 };

/** @returns {'starter' | 'bench' | 'dnp'} */
export function playerParticipation(row, minutes, entered) {
  if (row.starter) return 'starter';
  if (row.didNotPlay) return 'dnp';
  return row.active || minutes > 0 || entered || row.stats?.some(value => /[1-9]/.test(String(value))) ? 'bench' : 'dnp';
}

export function orderBoxScorePlayers(players) {
  return [...players].sort((first, second) =>
    groupOrder[first.participation] - groupOrder[second.participation] || (second.min ?? -1) - (first.min ?? -1));
}
