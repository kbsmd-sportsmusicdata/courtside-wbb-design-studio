"use client";
import { useEffect, useState } from 'react';
import { SeasonFile, idleSeason } from '../lib/season.mjs';

/** The file's contents, as checked by usableSeason. */
export type SeasonTeam = {through?: string; season?: Record<string, number>; rank?: Record<string, number>; last5?: Record<string, number>; last5_rank?: Record<string, number>};
export type SeasonPlayer = {name: string; pos: 'G' | 'F' | 'C' | null; games: number; season?: Record<string, number>; last5?: Record<string, number>; percentile?: Record<string, number>};
export type SeasonData = {d1_teams: number; teams: Record<string, SeasonTeam>; players: Record<string, SeasonPlayer>; peers?: Record<string, Record<string, number>>};
export type Season = {status: string; data: SeasonData | null; teamIds: string[]};

const idle = idleSeason() as Season;

/** The open game's season file, read once beside the live feed. A failed request is retried twice,
 * at the poll's 30-second pace: on its own timer, because a finished game stops polling. */
export function useSeason(eventId: string, date: string | undefined, teamIds: string[]): Season {
  const [season, setSeason] = useState<Season & {eventId: string}>({eventId: '', ...idle});
  const teams = teamIds.join(',');
  useEffect(() => {
    if (!eventId || !date || teams.split(',').length !== 2) return;
    const own = teams.split(',');
    const next = new SeasonFile({eventId, date, teamIds: own}, {onChange: () => setSeason({eventId, status: next.status, data: next.data, teamIds: own})});
    next.poll();
    const retry = setInterval(() => next.poll(), 30000);
    return () => { clearInterval(retry); next.stop(); setSeason({eventId: '', ...idle}); };
  }, [eventId, date, teams]);
  return season.eventId === eventId ? season : idle;
}
