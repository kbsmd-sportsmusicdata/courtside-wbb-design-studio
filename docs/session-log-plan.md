# Downloadable session log

User authorization: add the downloadable validation log proposed in this chat. Continue with the current Sites-only prototype and preserve its private audience and formulas. Other requested features can be planned when supplied; this change is scoped to observability and export.

## Design

Record automatically from page open. A single tab session spans selected games, date changes and reloads. Save compact public sports data in sessionStorage when available; keep recording in memory if storage is unavailable and visibly report that limitation. Closing the tab ends retention; no external database or unattended logging is added. Download a versioned JSON file from the toolbar or Feed status, including session metadata, source request starts/success/errors/cancellations, timing, cadence, retries, route, score/clock distinction, summary team/player metrics, play baseline and ID revisions, pause/resume, visibility/connectivity events, and final confirmation. Record existing plays as a baseline, not newly observed plays. Include last-good age and separate upstream metadata. Do not collect profile, cookies, credentials, arbitrary headers or raw URLs.

Bound recording at 6,000 entries and approximately 3.5 MB; if entries are dropped, retain explicit counts and notify the viewer. Export remains functional after recording errors. An audit callback must never alter polling behavior. Error events preserve the attempted route and HTTP/retry information. Repeated unchanged snapshots record retrieval/cadence but omit redundant box and play details. The app still replaces complete summaries and uses the original metrics.

## Implementation plan

- [ ] Add failing session-recorder tests: compact snapshots, baseline/deltas, corrected before/after records, string IDs, source separation, unchanged requests, credentials omitted, persistence/reload, corrupt/unavailable storage, retention, immutable export, and integration with retries/final/cancellation.
- [ ] Add `lib/session-log.mjs`, audit events to `lib/poller.mjs`, route/error metadata to `lib/feed.mjs`, and a stable recorder hook. Run targeted tests, then existing suite. Source interfaces are one-way: poller emits events; recorder compacts/copies them; recording exceptions do not affect polling.
- [ ] Add download controls and log status to the existing UI. Browser QA flow: open app → requests record → pause/resume and switch game → download → verify exported JSON → reload → verify retained log. Check desktop and mobile, build/typecheck, review, package, publish and repeat deployed download.

Review focus: storage quota/denial must not break live stats; selection changes and aborted requests remain attributed to the correct game; pending versus completed requests are distinguishable; logging must not overstate newly observed plays or actual provider freshness; export contains no auth material; full-game retention limits must be explicit.
