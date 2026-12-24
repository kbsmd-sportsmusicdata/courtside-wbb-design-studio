export function divisionITeamIds(csv) {
  // The team name can be quoted. ESPN's numeric ID is the last column.
  return new Set(csv.split(/\r?\n/).flatMap(row => {
    const id = /,(\d+)\s*$/.exec(row)?.[1];
    return id ? [id] : [];
  }));
}

export function isDivisionIMatchup(competition, teamIds) {
  const competitors = competition?.competitors;
  if (!Array.isArray(competitors) || competitors.length !== 2) return false;
  const ids = competitors.map(competitor => String(competitor?.team?.id ?? ''));
  return ids[0] !== ids[1] && ids.every(id => teamIds.has(id));
}
