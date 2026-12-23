# Courtside / WBB — approved scope and implementation plan

Implements the user's approved five-phase Sites-only plan from DuckDB: WB. The user explicitly prioritized a real functional prototype and requested immediate implementation; no additional concept approval gate. Private Site, no DuckDB or external backend, no season ratings invented from live totals.

Architecture: supplied Sites Vinext/React starter, pure ESPN adapter, independent scoreboard and summary request states, browser-first fetch with same-Site server fallback. 30-second refresh while open; no overlapping requests; final games stop after scoreboard and summary agree; failures retain good data and use 60/120-second backoff and Retry-After. Browser reload fetches a complete current snapshot. Summary is authoritative for all box metrics, plays, runs, and watch tallies. Scoreboard is authoritative for visible score/clock when available. Source timestamp, successful retrieval, changed payload, last play wallclock, and failed requests remain distinct.

Visual reference: ../courtside-concept.png. White surface, ink #14252d rail/text, teal #176b60 actions, cool #f3f6f6 table headers, thin #d6e1e4 rules, 6px radii, system sans, tabular numbers. 260px rail and fluid main; 2-column overview to 1-column mobile; horizontal table scrolling contained. No raster UI or decorative assets. Above-fold copy: Courtside / WBB, Broadcast stat pack, Date, Games, Open event ID, Load, matchup, Refresh now, Auto · 30s, source labels, Overview, Players, Play-by-play, Feed status. Additional user-required freshness/error labels are intentional functional extensions. Data in the concept is illustrative and must be replaced by ESPN.

Files: lib/statpack.mjs parses summary and reconciles plays; lib/feed.mjs validates endpoints and handles timeout/backoff; hooks/use-live-game.ts owns polling and cancellation; components/statpack.tsx owns reusable tables, score, and views; app/page.tsx composes; app/api/espn/route.ts provides fixed-host fetch; tests contain the downloaded 401918851 fixture and Python-generated expectations.

## Tasks
- [ ] Verify both ESPN endpoints in deployed Sites; test browser route first and server fallback.
- [ ] Write failing adapter, correction, missing-data, watch tally, transport/backoff tests. Implement formulas exactly and compare every Python output field for 2 teams and 22 players.
- [ ] Implement refresh engine with partial success, event-switch isolation, final state agreement, and last-good preservation.
- [ ] Build functional desktop/mobile views and error/empty/loading states.
- [ ] Build, browser QA, publish private, verify deployed endpoints and an actual in-progress game if available. Record unverified full-game lifecycle honestly.

Shared interfaces: feed returns {data, fetchedAt, route, upstreamDate, age}; adapter consumes only data; each source retains metadata separately. Event changes invalidate pending responses. No preloaded fixture is used in production.

Review focus: racing event/date changes, partial failure with newer score, missing positional statistics, corrected/removed plays, stale CDN responses, mixed final/in-progress sources, and source labels that might imply more freshness than observed.

## Broadcast backlog

Bring this list up when reviewing the first complete live-game session and its downloaded log. Check the feed from tip to final for freshness gaps, score and play corrections, event switching if used, and final-state agreement. Capture any layout changes the operator wants now. Apply fixes before the trial if they resolve clipping, difficult-to-find controls, or another obstacle to running the game.

- [ ] After the first full-game review, apply the remaining layout changes in priority order based on what slowed down the operator.
- [ ] In the same usability pass, pilot comparison emphasis in Team Comparison. Use bold type or a light tint and a cue that also works without color. Agree on whether each row shows the higher value or the favorable value, including lower turnovers. Leave ties and missing values neutral. Extend the treatment to other views after testing readability.
- [ ] Once the session log confirms usable play-by-play timing, add an Overview game-flow chart of score margin by game clock. Update using the existing 30-second refresh and mark 5:00 and 0:00 in each regulation quarter for broadcast recaps. Give overtime its own segment and retain the final chart.
- [ ] Once the session confirms stable player-box updates, add quiet in-app alerts. Start with double-double watch at 10 in one category and 8 or 9 in another across points, rebounds, assists, steals, and blocks. Show which stat is needed, then mark the milestone when reached. Consider four fouls and an 8–0 run. Deduplicate alerts and account for ESPN corrections before adding more.
