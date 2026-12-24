import { elapsedGameSeconds } from './scoring-momentum.mjs';

export const USAGE_MAP_MINIMUM = Object.freeze({ elapsedMinutesShare: 0.25, trueShotAttempts: 3 });

export function usageMapEligibility(players, status) {
  const clock = status.state === 'post' && status.completed !== false ? '0:00' : status.clock;
  const elapsed = elapsedGameSeconds(status.period, clock);
  const minimumMinutes = elapsed === null ? null : elapsed / 60 * USAGE_MAP_MINIMUM.elapsedMinutesShare;
  const eligible = [];
  let belowMinimum = 0;

  for (const player of players) {
    if ((Number.isFinite(player.trueShotAttempts) && player.trueShotAttempts < USAGE_MAP_MINIMUM.trueShotAttempts) ||
        (minimumMinutes !== null && Number.isFinite(player.min) && player.min < minimumMinutes)) {
      belowMinimum++;
    } else if (minimumMinutes !== null && Number.isFinite(player.min) && Number.isFinite(player.trueShotAttempts)) {
      eligible.push(player);
    }
  }
  return { minimumMinutes, eligible, belowMinimum };
}
