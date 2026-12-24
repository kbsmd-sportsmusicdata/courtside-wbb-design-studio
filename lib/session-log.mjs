import { adaptSummary, competitionTeams, gameStatus } from './statpack.mjs';

export const SESSION_LOG_KEY = 'courtside-wbb-session-log-v1';
const copy = value => JSON.parse(JSON.stringify(value));
const pick = (object, keys) => Object.fromEntries(keys.filter(key => object[key] !== undefined).map(key => [key, object[key]]));
const byteLength = value => new TextEncoder().encode(JSON.stringify(value)).length;
const PLAY_KEYS = ['text', 'scoringPlay', 'scoreValue', 'shootingPlay', 'pointsAttempted', 'awayScore', 'homeScore', 'wallclock'];
const plainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
function validSavedState(saved) {
  return plainObject(saved) && saved.schemaVersion === 1 && typeof saved.sessionId === 'string' && Number.isFinite(saved.startedAt)
    && Array.isArray(saved.entries) && saved.entries.every(entry => plainObject(entry) && typeof entry.type === 'string' && Number.isFinite(entry.at))
    && Number.isSafeInteger(saved.droppedEntries) && saved.droppedEntries >= 0
    && (saved.evictedCheckpoints === undefined || (Number.isSafeInteger(saved.evictedCheckpoints) && saved.evictedCheckpoints >= 0))
    && (saved.observedSources === undefined || (Array.isArray(saved.observedSources) && saved.observedSources.length <= 256 && saved.observedSources.every(key => typeof key === 'string' && /^(\d{9})?:(summary|scoreboard)$/.test(key))))
    && plainObject(saved.checkpoints) && Object.entries(saved.checkpoints).every(([key, checkpoint]) => /^(\d{9})?:(summary|scoreboard)$/.test(key)
      && plainObject(checkpoint) && (!key.endsWith(':summary') || (Array.isArray(checkpoint.plays) && checkpoint.plays.every(play => plainObject(play) && typeof play.id === 'string'))));
}

function compactPlay(play) {
  return {
    id: String(play.id),
    ...pick(play, PLAY_KEYS),
    sequenceNumber: play.sequenceNumber == null ? null : String(play.sequenceNumber),
    type: { id: play.type?.id == null ? null : String(play.type.id), text: play.type?.text ?? null },
    period: play.period?.number ?? null,
    clock: play.clock?.displayValue ?? null,
    teamId: play.team?.id == null ? null : String(play.team.id),
    participants: (play.participants ?? []).map(part => String(part.athlete?.id ?? '')).filter(Boolean),
    coordinate: play.coordinate ? pick(play.coordinate, ['x', 'y']) : null,
  };
}

export class SessionLog {
  /** @param {{storage?: {getItem: (key: string) => string | null, setItem: (key: string, value: string) => void} | null, now?: () => number, id?: () => string, maxEntries?: number, maxBytes?: number, onChange?: (info: any) => void}} options */
  constructor({ storage = null, now = Date.now, id = () => crypto.randomUUID(), maxEntries = 6000, maxBytes = 3_500_000, onChange = (_info) => {} } = {}) {
    Object.assign(this, { storage, now, maxEntries, maxBytes, onChange });
    this.persistence = storage ? 'tab' : 'memory';
    this.notice = '';
    this.state = { schemaVersion: 1, sessionId: id(), startedAt: now(), entries: [], droppedEntries: 0, evictedCheckpoints: 0, observedSources: [], observedHistoryPartial: false, checkpoints: {} };
    if (storage) {
      try {
        const saved = storage.getItem(SESSION_LOG_KEY);
        if (saved) {
          const restored = JSON.parse(saved);
          if (!validSavedState(restored)) throw new Error('Invalid saved log');
          restored.evictedCheckpoints ??= 0;
          restored.observedSources ??= [...new Set(restored.entries.filter(entry => entry.type === 'request_success').map(entry => `${entry.eventId}:${entry.source}`))].slice(-256);
          restored.observedHistoryPartial ??= restored.droppedEntries > 0;
          this.state = restored;
        }
      } catch {
        this.notice = 'The previous log could not be restored. A new recording has started.';
        this.persistence = 'memory';
      }
    }
  }

  info() {
    return { sessionId: this.state.sessionId, startedAt: this.state.startedAt, entries: this.state.entries.length, droppedEntries: this.state.droppedEntries, persistence: this.persistence, notice: this.notice };
  }

  record(event) {
    const entry = {
      type: event.type,
      at: event.at ?? this.now(),
      ...pick(event, ['eventId', 'date', 'source', 'pollId', 'manual', 'startedAt', 'durationMs', 'scheduledAt', 'lateByMs', 'sincePreviousAttemptMs', 'retrievedAt', 'payloadChanged', 'httpStatus', 'route', 'upstreamDate', 'age', 'status', 'message', 'errorStage', 'retryAfterMs', 'nextAt', 'lastGoodAt', 'lastGoodAgeMs', 'visibility', 'online', 'paused', 'reason', 'final', 'hiddenGameIds', 'size', 'gameState', 'clock']),
    };
    if (event.type === 'request_success') this.addSnapshot(entry, event);
    this.state.entries.push(copy(entry));
    this.trim();
    if (this.storage) {
      try {
        this.storage.setItem(SESSION_LOG_KEY, JSON.stringify(this.state));
        this.persistence = 'tab';
      } catch {
        this.persistence = 'memory';
        this.notice = 'Browser storage is unavailable or full. Recording continues in memory; download before reloading.';
      }
    }
    try { this.onChange(this.info()); } catch { /* Recording must never interrupt the live feed. */ }
  }

  addSnapshot(entry, event) {
    const key = `${event.eventId}:${event.source}`;
    const previous = this.state.checkpoints[key];
    const data = event.data;
    let snapshot;
    if (event.source === 'scoreboard') {
      const selected = data.events?.find(game => String(game.id) === String(event.eventId));
      const comp = selected?.competitions?.[0];
      snapshot = { selectedEventAvailable: !!selected, slateEvents: data.events?.length ?? 0, status: comp ? gameStatus({ ...comp, status: selected.status ?? comp.status }) : null, teams: comp ? competitionTeams(comp) : [] };
    } else {
      const model = adaptSummary(data);
      snapshot = { status: model.status, teams: model.teams, players: model.players, playCount: model.plays.length };
      const current = new Map((data.plays ?? []).filter(play => play.id != null).map(play => [String(play.id), compactPlay(play)]));
      const old = new Map((previous?.plays ?? []).map(play => [play.id, play]));
      const added = [], changed = [], removed = [];
      if (previous) {
        for (const [id, play] of current) {
          if (!old.has(id)) added.push(play);
          else if (JSON.stringify(old.get(id)) !== JSON.stringify(play)) changed.push({ before: old.get(id), after: play });
        }
        for (const [id, play] of old) if (!current.has(id)) removed.push(play);
      }
      const seenBefore = this.state.observedSources.includes(key);
      entry.plays = { baseline: !previous, baselineReason: previous ? null : seenBefore ? 'checkpoint_not_retained' : this.state.observedHistoryPartial ? 'previous_history_unavailable' : 'first_observation', baselineCount: previous ? 0 : current.size, ...(!previous ? { baselineRecords: [...current.values()] } : {}), total: current.size, duplicateIds: (data.plays?.length ?? 0) - current.size, added, changed, removed };
      delete this.state.checkpoints[key];
      this.state.checkpoints[key] = { plays: [...current.values()] };
    }
    if (event.payloadChanged !== false || !previous) entry.snapshot = snapshot;
    if (event.source === 'scoreboard') { delete this.state.checkpoints[key]; this.state.checkpoints[key] = {}; }
    this.state.observedSources = this.state.observedSources.filter(source => source !== key);
    this.state.observedSources.push(key);
    if (this.state.observedSources.length > 256) { this.state.observedSources.shift(); this.state.observedHistoryPartial = true; }
  }

  trim() {
    // Checkpoints are only a recent comparison cache, not the downloadable history.
    while (Object.keys(this.state.checkpoints).length > 8 || byteLength(this.state.checkpoints) > this.maxBytes / 4) {
      const oldest = Object.keys(this.state.checkpoints)[0];
      if (!oldest) break;
      delete this.state.checkpoints[oldest];
      this.state.evictedCheckpoints++;
    }
    while (this.state.entries.length > this.maxEntries || (this.state.entries.length > 1 && byteLength(this.state) > this.maxBytes)) {
      this.state.entries.shift();
      this.state.droppedEntries++;
    }
  }

  export() {
    return copy({
      schemaVersion: 1,
      app: 'Courtside / WBB',
      recorderVersion: '2026-11-18.1',
      sessionId: this.state.sessionId,
      startedAt: this.state.startedAt,
      exportedAt: this.now(),
      targetRefreshMs: 30000,
      staleAfterMs: 75000,
      retention: { scope: 'This browser tab', persistence: this.persistence, droppedEntries: this.state.droppedEntries, evictedCheckpoints: this.state.evictedCheckpoints, maxEntries: this.maxEntries, maxBytes: this.maxBytes, notice: this.notice },
      methodology: { possessionFtCoefficient: 0.475, trueShootingFtCoefficient: 0.44, scoreAndClock: 'scoreboard when available', boxAndPlays: 'summary', baselineMeaning: 'Existing plays at first observation; not newly observed plays.', timestamps: 'Unix milliseconds; retrieval time is not ESPN event freshness.', observedFields: 'Public game/box data and selected play fields only. No account information, cookies or authorization headers.' },
      entries: this.state.entries,
    });
  }
}
