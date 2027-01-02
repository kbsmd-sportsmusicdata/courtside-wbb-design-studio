// The season file: what both teams and their players had done before this game. The daily job on the
// season-stats branch makes one per game; the app reads it once and never polls it.
import {dateInZone} from './selection.mjs';

/** Where the files live. Empty turns the whole feature off: no request, nothing shown. */
export const SEASON_BASE = 'https://raw.githubusercontent.com/kbsmd-sportsmusicdata/courtside-wbb-design-studio/season-stats/season';

const eastern = date => dateInZone(date, 'America/New_York');

/** The year the season ends: November 2026 to April 2027 is 2027. */
export function seasonYear(date) {
  const [year, month] = eastern(date).split('-').map(Number);
  return month >= 7 ? year + 1 : year;
}

/** True only for this game's file, counted up to no later than the game itself. */
export function usableSeason(data, {eventId, teamIds, date}) {
  return Boolean(data) && data.schema === 1 && String(data.event_id) === String(eventId)
    && teamIds.length === 2 && teamIds.every(id => data.teams?.[id])
    && ['players', 'peers', 'scale'].every(key => data[key] && typeof data[key] === 'object')
    && typeof data.before === 'string' && data.before <= eastern(date);
}

/** What the screens hear before there is an answer: off when there is no address, so nothing is shown. */
export const idleSeason = (base = SEASON_BASE) => ({status: base ? 'waiting' : 'off', data: null, teamIds: []});

/**
 * One game's file. Each call to poll() makes at most one request, until there is an answer or three have failed.
 * status: off, waiting, loaded, missing or failed.
 */
export class SeasonFile {
  constructor(game, {base = SEASON_BASE, fetcher = (...args) => fetch(...args), timeout = 8000, onChange = () => {}} = {}) {
    Object.assign(this, {game, base, fetcher, timeout, onChange, data: null, tries: 0, busy: false, status: base ? 'waiting' : 'off'});
    this.controller = new AbortController();
  }

  async poll() {
    if (this.status !== 'waiting' || this.busy) return;
    this.busy = true;
    const timer = setTimeout(() => this.controller.abort(new Error('Request timed out')), this.timeout);
    try {
      const {eventId, date} = this.game;
      const response = await this.fetcher(`${this.base}/${seasonYear(date)}/${eventId}.json`, {signal: this.controller.signal});
      if (response.status === 404) this.settle('missing');
      else if (!response.ok) throw new Error(`HTTP ${response.status}`);
      else {
        const text = await response.text();
        let data = null;
        try { data = JSON.parse(text); } catch { /* A cut-off file counts as missing. */ }
        this.settle(usableSeason(data, this.game) ? 'loaded' : 'missing', data);
      }
    } catch {
      if (this.stopped) return;
      this.controller = new AbortController();
      if (++this.tries >= 3) this.settle('failed');
    } finally {
      clearTimeout(timer);
      this.busy = false;
    }
  }

  settle(status, data = null) {
    if (this.stopped) return;
    this.status = status;
    this.data = status === 'loaded' ? data : null;
    this.onChange(this);
  }

  stop() {
    this.stopped = true;
    this.controller.abort();
  }
}

export const monthDay = day => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});

/** Feed status's one line about the file. Nothing while it is still loading, or with the feature off. */
export function seasonNote(status, data, teamIds = []) {
  if (status === 'missing') return 'Season numbers: not available for this game';
  if (status === 'failed') return 'Season numbers: couldn’t load';
  if (status !== 'loaded') return '';
  // The later of the two teams' last counted games.
  const through = teamIds.map(id => data.teams[id]?.through).filter(Boolean).sort().at(-1);
  return through ? `Season numbers: loaded, through ${monthDay(through)}` : 'Season numbers: loaded';
}
