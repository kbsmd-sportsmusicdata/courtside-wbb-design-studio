import { remainingGameSeconds } from './scoring-momentum.mjs';
import { gameStatus } from './statpack.mjs';

const namedLabels = new Map([
  ['STATUS_POSTPONED', 'Postponed'],
  ['STATUS_CANCELED', 'Canceled'],
  ['STATUS_CANCELLED', 'Canceled'],
  ['STATUS_DELAYED', 'Delayed'],
  ['STATUS_DELAY', 'Delayed'],
]);

function tipTime(date) {
  const tip = date ? new Date(date) : null;
  return tip && Number.isFinite(tip.getTime())
    ? tip.toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit', timeZoneName: 'short'})
    : 'Scheduled';
}

export function readGameState(competition, event) {
  const raw = event?.status ?? competition?.status;
  const status = gameStatus({...competition, status: raw});
  const {name = ''} = raw?.type ?? {};
  const detail = status.detail.trim();

  const knownLabel = namedLabels.get(name);
  if (knownLabel) return {...status, label: knownLabel, live: false};
  if (status.state === 'post' || /^STATUS_FINAL/.test(name) || /^final\b/i.test(detail)) {
    return {...status, label: 'Final', live: false};
  }
  if (status.state === 'pre') {
    return {...status, label: tipTime(event?.date ?? competition?.date), live: false};
  }
  if (name === 'STATUS_HALFTIME' || /half\s*time/i.test(detail)) {
    return {...status, label: 'Half', live: false};
  }

  const overtime = /\b(\d+)?\s*(?:OT|overtime)\b/i.exec(detail);
  const numberedQuarter = /\b(\d+)(?:st|nd|rd|th)\b|\bQ(\d+)\b/i.exec(detail);
  const period = Number(raw?.period) ||
    (overtime ? 4 + Number(overtime[1] || 1) : Number(numberedQuarter?.[1] ?? numberedQuarter?.[2])) ||
    status.period;
  const periodLabel = period > 5 ? `${period - 4}OT` : period === 5 ? 'OT' : period > 0 ? `Q${period}` : '';
  const clock = raw?.displayClock || /^(\d+(?::\d{2})?(?:\.\d+)?)\s*-/.exec(detail)?.[1] || status.clock;
  const remaining = remainingGameSeconds(clock);
  if (name === 'STATUS_END_PERIOD' || /^end\b/i.test(detail) || remaining === 0) {
    return {...status, period, clock, label: periodLabel ? `End ${periodLabel}` : 'End of period', live: false};
  }
  const label = [periodLabel, remaining == null ? '' : clock].filter(Boolean).join(' · ') || 'Live';
  return {...status, period, clock, label, live: true};
}
