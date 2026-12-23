function overallRecord(records) {
  const overall = records?.find(record => record.type === 'total');
  return overall?.summary || overall?.displayValue || null;
}

function top25Rank(value) {
  const rank = Number(value);
  return Number.isInteger(rank) && rank >= 1 && rank <= 25 ? rank : null;
}

export function teamContextById(scoreboardCompetition, summary) {
  const scoreboard = scoreboardCompetition?.competitors ?? [];
  const gameSummary = summary?.header?.competitions?.[0]?.competitors ?? [];
  const scoreboardById = new Map(scoreboard.map(entry => [String(entry.team?.id), entry]));
  const summaryById = new Map(gameSummary.map(entry => [String(entry.team?.id), entry]));
  const standingsByTeam = new Map();
  const conferencesById = new Map();

  for (const group of summary?.standings?.groups ?? []) {
    const conference = group.shortDivisionHeader || group.divisionHeader || null;
    const groupId = group.href?.match(/\/group\/(\d+)(?:[/?#]|$)/)?.[1];
    if (groupId && conference) conferencesById.set(groupId, conference);
    for (const entry of group.standings?.entries ?? []) {
      if (entry.id != null) standingsByTeam.set(String(entry.id), { conference, overall: overallRecord(entry.stats) });
    }
  }

  const teams = new Map();
  for (const id of new Set([...scoreboardById.keys(), ...summaryById.keys()])) {
    if (id === 'undefined' || id === 'null') continue;
    const scoreEntry = scoreboardById.get(id);
    const summaryEntry = summaryById.get(id);
    const standings = standingsByTeam.get(id);
    const scoreTeam = scoreEntry?.team;
    const summaryTeam = summaryEntry?.team;
    const conferenceId = scoreTeam?.conferenceId ?? summaryTeam?.groups?.id;
    teams.set(id, {
      school: scoreTeam?.location || summaryTeam?.location || summaryTeam?.shortDisplayName || scoreTeam?.shortDisplayName || null,
      rank: top25Rank(scoreEntry?.curatedRank?.current ?? summaryEntry?.rank),
      conference: conferencesById.get(String(conferenceId)) ?? standings?.conference ?? null,
      overall: overallRecord(scoreEntry?.records) ?? overallRecord(summaryEntry?.record) ?? standings?.overall ?? null,
    });
  }
  return teams;
}
