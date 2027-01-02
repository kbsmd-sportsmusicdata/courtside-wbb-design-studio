# Courtside season context: season, last 5 and position percentiles

**For:** Claude Code, in the app repo. **Owner:** Krystal. **Written:** January 1, 2027, against `main` at `63b611b`, and checked again at `70209cb` (pull request 32). Version 2: the daily files now live in this repo.

Krystal picked "ESPN stats first" on January 1. That reopens the season work set aside on December 23: the "Later" section of `docs/HANDOFF-visuals_2026-12-23.md` no longer holds for pick 6e, V7a and V8. Everything else in that file and in `AGENTS.md` still applies.

Think of it as the scouting card a broadcaster gets before tip. One small file per game says what both teams and their players had done **before** that game, and the live app reads it once.

## What gets built

| Step | Screen | What the reader gets |
| --- | --- | --- |
| S0 | None | The loader, the checks and the test files. Nothing shows yet. |
| S1 | Overview, Head to head | A switch: This game, Season, Last 5. Ranks among D-I teams. |
| S2 | Players, Player view | Season and recent form, and season percentiles by position. |
| S3 | Recap, and Compare two on Players | The player radar against the season, and two players' season shapes. |

One branch and one pull request each, in that order. Each step is safe to merge: with no file, the app looks as it does today.

## Where the files live

Krystal made this repo public on January 1 and asked for the daily job here. **The job is pull request 33**, which adds only `season-data/` and one workflow. It ran once on GitHub on January 1 and made 172 files. Don't rebuild it or change it in these steps.

The base address is:

```
https://raw.githubusercontent.com/kbsmd-sportsmusicdata/courtside-wbb-design-studio/season-stats/season
```

- The files sit on the `season-stats` branch. It holds only data and is rewritten as one commit on each run. Don't merge it, branch from it or build from it.
- The files load only while this repo is public. If it goes private again, the season parts hide themselves, as for any missing file.

**One answer still needed from Krystal: the data contract.** S0 adds a section to it; see "Contract additions". `AGENTS.md` says to ask first.

Publishing the app stays with Krystal, from Codex, as always.

## Files in the zip

The zip is laid out as repo folders.

| Path | What it is |
| --- | --- |
| `docs/HANDOFF-season-context_2027-01-01_v2.md` | This file |
| `docs/mockups/season/*.png` | Four pictures: where things go and what they say. All numbers in them are real. |
| `tests/fixtures/season/401915894.json` | Season file for IU Indianapolis at South Dakota State (Dec 19), which is already a test game |
| `tests/fixtures/season/401918851.json` | Season file for Florida Gulf Coast at South Carolina (Nov 17). Early season, so no last 5 and no percentiles. |
| `tests/fixtures/season/401912839.json` | Season file for South Carolina at Texas (Jan 3), as built on January 1 |
| `tests/fixtures/season/expected.json` | Expected radar numbers for the two finished games |

## Don't touch

- The live feed, `LivePoller`, its timing, and the score. A missing, slow or broken season file must never delay or change them.
- "Standing in this game", its name and its caption. It ranks a player within tonight's game. The new percentiles rank that player within D-I. They are different numbers, so keep the words apart.
- The locked decisions in `AGENTS.md`, including Head to head's nine rows for this game.
- Recap snapshots already saved. An older one just lacks the new view.

## S0. The loader

**Do**

1. Add `lib/season.mjs`, with one constant for the base address above. Empty means the whole feature is off: no request, no buttons, no placeholder.
2. When a game opens, fetch `{base}/{season}/{event_id}.json` once from the browser. `season` is the year the season ends, so November 2026 to April 2027 is `2027`. Keep it in memory for that game.
3. Use the file only if `schema` is `1`, `event_id` matches the open game, both teams are in `teams`, and `before` is no later than the game's date (Eastern). Otherwise treat it as missing.
4. A 404 means there is no file: hide everything, quietly. On a network error or timeout, try again on the next two polls, then stop.
5. Look players up by `athlete_id`, not by the app's `team:athlete` ID and not by name.
6. In Feed status, add one line: `Season numbers: loaded, through Dec 31`, `not available for this game` or `couldn't load`. Replace the note that says season ratings need a separate snapshot. Credit the source there: `Season and last 5 are Courtside's calculations from SportsDataverse's ESPN data (CC BY 4.0)`, with a link to the license. The license asks for the credit.

**The file**

| Key | Holds |
| --- | --- |
| `before` | The game's date. Only earlier games are counted. |
| `d1_teams` | How many D-I teams the ranks cover |
| `teams.{team_id}` | `games`, `through` (date of the last game counted), `season`, `rank`, and with 5 or more games `last5` and `last5_rank` |
| `players.{athlete_id}` | `name`, `pos` (`G`, `F`, `C` or null), `games`, `minutes`, `season`, and when there's enough `last5` and `percentile` |
| `peers.{pos}.{stat}` | How many players that percentile compares with |
| `scale.{pos}.{stat}` | 101 season values, lowest to highest, used in S3 to place this game |

- Stat names match the app's own: `efg_pct`, `orb_pct`, `pts_40`, `stl_blk_40` and so on. New ones are `ppp`, `opp_ppp`, `tp_pct` and, for players, `min_pg`, `pts_pg`, `reb_pg`, `ast_pg` and `tov_pg`. Team counts (`reb`, `oreb`, `ast`, `to`, `stl`, `blk`, `bench_points`) are per game.
- Shares are decimals, as everywhere in the app. A stat with too little behind it is left out, never 0.
- Ranks and percentiles are already turned around where lower is better. Rank 1 and the top percentile are always the good end. Never flip them again.
- A percentile can round to 100. Plot 100, but write it as `99th`.

**Check:** the three fixture files load and pass. A wrong event ID, `schema` 2, a `before` later than the game and a cut-off file each count as missing. With the constant empty, the app makes no request and every existing test passes unchanged.

## S1. Overview: Head to head

Pictures: `overview-head-to-head.png`, `overview-this-game-final.png`.

**Do**

1. Add a switch under the title: `This game`, `Season`, `Last 5`. Use the `cv-switch` pill look.
2. **This game** keeps its nine rows, bars and bold rule. Add a small muted line under each value, such as `Season 42.4%`. While the game is on, only Effective FG% and True shooting get it. At Final, all nine do. A half's 16 rebounds beside a full-game average would read as a bad night.
3. **Season** and **Last 5** show seven rows, each with a rank under the value:

| Row | Key | Shown as |
| --- | --- | --- |
| Points per possession | `ppp` | `1.24` |
| Points allowed per possession (lower is better) | `opp_ppp` | `0.75` |
| Effective FG% | `efg_pct` | `56.2%` |
| 3-point % | `tp_pct` | `37.1%` |
| Turnover rate (lower is better) | `tov_pct` | `14.4%` |
| Offensive rebound % | `orb_pct` | `47.4%` |
| Free throw rate | `ft_rate` | `33.7%` |

4. Bold the better side only when the gap is 3 percentage points or more, or 0.05 points per possession. Bars scale within their row, as now.
5. Caption: `Season through Dec 31. D-I games only. Ranks are out of 363 D-I teams.` For Last 5: `Each team's last 5 games, through Dec 31.` If the two teams' `through` dates differ, name both, as the second picture does.
6. Before tip-off, open on Season instead of showing only "Box stats start at tip-off". When the game starts, go to This game unless the reader has picked a view. This works from the scoreboard's team IDs, because there's no box yet.

**Missing:** no file means no switch, and the card looks as it does today. A team with no `last5` shows `—`, and the caption says `Last 5 needs 5 D-I games`.

**Check, South Carolina at Texas (`401912839`)**

| Row | SC season | TEX season | SC last 5 | TEX last 5 |
| --- | --- | --- | --- | --- |
| Points per possession | 1.24, 2nd | 1.23, 5th | **1.34, 1st** | 1.10, 30th |
| Points allowed | 0.75, 16th | 0.75, 14th | 0.77, 33rd | 0.82, 62nd |
| Effective FG% | 56.2%, 8th | 53.7%, 25th | **58.6%, 7th** | 46%, 170th |
| 3-point % | **37.1%, 13th** | 32.9%, 89th | **33.9%, 98th** | 19%, 357th |
| Turnover rate | 14.4%, 12th | 11.9%, 2nd | 12.2%, 5th | 13.4%, 12th |
| Offensive rebound % | **47.4%, 1st** | 41%, 15th | **48.6%, 1st** | 42.7%, 12th |
| Free throw rate | 33.7%, 66th | 33.6%, 71st | 29.6%, 155th | **41.4%, 10th** |

Bold marks the side that should be bold on screen. `1.10` keeps its zero, because points per possession show two decimals.

**Check, `401915894` at Final:** Effective FG% reads 46% (Season 42.4%) for IU Indianapolis and 51.7% (Season 52.9%) for South Dakota State. Bench points read 16 (Season 18.3) and 28 (Season 18.9).

## S2. Players: the Player view

Picture: `players-season-cards.png`. The Player view now runs picker, spotlight with the full player line, net rating and On/Off, then the pair of "Standing in this game" and the radar. Add a second pair under that one, in the same `cv-pair cv-level` layout. Nothing above it moves. With no box score yet, the tab shows the waiting message from pull request 32, and these cards wait with it.

**Do**

1. **Season and recent form:** a table with rows This game, Last 5 and Season, and columns MIN, PTS, REB, AST, TS% and Usage. This game reads the same values as the player line. The other two are per game, from `min_pg`, `pts_pg`, `reb_pg`, `ast_pg`, `ts_pct` and `usg_pct`. Show the game count under Season. Caption: `Last 5 are the last 5 games played. D-I games only, through Dec 13.` Use the player's team's `through` date.
2. **Season percentiles, D-I forwards** (or guards, or centers): five bars for pick 6e, in this order: TS%, AST%, Low TOV%, RIM%, DREB%. Each shows the season value in muted text and the percentile, such as `94th`. Caption: `Compared with up to 886 forwards with 5+ games and 100+ minutes. Higher is always better.` The number is the largest `peers` count among the five.
3. Add Show numbers to both cards, as the other cards have.
4. Keep both out of Box score, Compare two and Usage map.

**Missing**

- No `percentile`: `Percentiles need 5 games and 100 minutes`.
- One stat missing, because of too few shots: `—` and no bar.
- No `last5`: that row shows `—`.
- No listed position: show the form card alone.
- The player isn't in the file, because this is their first D-I game: This game alone, and `First D-I game this season`.

**Check, Brooklyn Meyer (`5109985`) in `401915894`**

| Row | MIN | PTS | REB | AST | TS% | Usage |
| --- | --- | --- | --- | --- | --- | --- |
| This game | 29 | 14 | 6 | 2 | 74.2% | 19.5% |
| Last 5 | 29.6 | 19 | 9 | 2.2 | 61.1% | 29.4% |
| Season, 10 games | 28.3 | 16.5 | 7.7 | 2.5 | 64.1% | 26.1% |

Percentiles among forwards: TS% 94th, AST% 95th, Low TOV% 85th, RIM% 87th, DREB% 84th.

**Also check:** Maggie Hartwig (`5178238`) has 9 games but 84 minutes, so that card shows the percentile message. Emilee Fox (`5240740`) has no RIM% percentile. In `401918851`, nobody has a last 5 or a percentile. In `401912839`, Madison Booker (`5175792`) reads 20.1 points a game, 24.4 over the last 5, and the 92nd percentile for TS%.

## S3. Recap: this game against the season

Picture: `recap-this-game-vs-season.png`.

**Do**

1. **Player radar on Recap:** add a view called `This game vs season` and open on it. Keep `Halves` as the second view; today it's the only one. It uses the five Halves axes: Scoring `pts_40`, Efficiency `ts_pct`, Playmaking `ast_40`, Role load `usg_pct` and Defense `stl_blk_40`.
   - **Season shape:** the player's `percentile` for each axis, dashed, in the neutral color.
   - **This game's shape:** solid, in the team's color. Place this game's rate on `scale[pos][stat]` with the existing `rank()` in `lib/visuals/game-visuals.mjs`, where the 101 values are the sample, `lower` is false and `goodCount` is true for all but usage. Export `rank()` rather than writing a second one.
   - **Don't use the "Standing in this game" scores here.** I tried the season on that scale and it misleads: most players make no corner 3s in one game, so a season average of 0.1 scores 80.
2. **What the snapshot needs:** each saved player gets this game's unrounded `rates` for those five stats, added in `playerData` in `lib/visuals/view.mjs`. The season file isn't saved with the snapshot. A snapshot saved before this change has no `rates`, so it shows Halves only.
3. **Compare two players, on Recap and Players:** add a switch, `This game` or `Season`. Season draws both players' `percentile` values on the same Style or Overall axes. It's never more than two shapes at once. In Season, the middle ring reads `Middle D-I player at the position`.
4. **Tooltips and Show numbers:** in the season views, say `95th percentile`, not `score 95`, and give the season rate, such as `23.3 points per 40`.
5. **Captions:** `Both shapes are percentiles among D-I forwards' season averages. One game swings far more than a season does.` On Compare two, in Season: `Each player is compared with D-I players at their own position.`

**Missing:** this game's shape keeps today's rules for enough minutes. A player with no `percentile` shows this game alone, with `Season shape needs 5 games and 100 minutes`. With no position, hide the view. In Booth mode, use the Booth colors, as the other cards do.

**Check, `401915894` at Final** (Scoring, Efficiency, Playmaking, Role load, Defense; the rest are in `expected.json`)

| Player | This game | Season |
| --- | --- | --- |
| Brooklyn Meyer, F | 87, 99, 81, 51, 99 | 95, 94, 92, 90, 63 |
| Audrey Shindelar, G | 99, 98, 90, 95, 37 | 61, 51, 21, 56, 31 |
| Emilee Fox, G | 75, 77, 73, 78, 0 | 88, 100, 92, 51, 15 |
| Maggie Hartwig, F | 13, missing, 93, 0, 0 | Needs 100 minutes |

**Check, Compare two in Season:** Meyer's Style reads Rim 97, Corner 3 0, Assists 92, Rebounds 77, Low bad passes 60, Low turnovers 64. Hailey Smith's (`5180434`) reads 83, 38, 69, 84, 88, 67. Meyer's Overall reads 95, 94, 92, 63, 77, 98.

## Contract additions

Put these to Krystal before S0 merges. The contract still holds 21 older suggestions waiting for an answer, so add these as new suggestions and leave those alone.

1. **How to read this contract:** a second source, the season file, read once per game and never polled.
2. **A new "Season context" section:** the keys in S0, the D-I only rule, the 5-game and 100-minute minimum, the position groups (PG and SG count as G; SF and PF as F), and the last 5 rule.
3. **Missing and late rules:** a missing season file hides its parts. It never shows the Updating badge.
4. **Overview components:** Head to head's Season and Last 5 rows, and the 0.05 rule.
5. **Recap snapshots:** the five `rates` saved per player.

**Where this meets other work Krystal has been offered**

- **Points by quarter** would also change the snapshot payload, `lib/period-recap.mjs`, `lib/visuals/view.mjs` and the Player view. Don't run it in parallel with S2 or S3. Finish one, merge, then rebase the other. Put both payload changes to Krystal together if they land in the same week.
- **The Booth visuals step** has its own screen and can go before or after. Season parts aren't planned for Booth in S1 to S3, so leave no gap for them.

## The daily job

It's in pull request 33, and `season-data/README.md` there explains it. What matters for the app:

- It's timed for 12:17, 4:17 and 8:17 AM Pacific, and covers D-I games today and in the next two days. The timed runs start once pull request 33 is merged.
- GitHub can start timed jobs hours late. Krystal's polls job has been landing 3 to 5.5 hours after its time. So an early game may miss the night before. Always show the `through` date.
- A game that has tipped off keeps its file. Games before January 1 have no file unless someone runs the job with a from and to date, so expect a 404 for them.
- Any web page can read the files (`access-control-allow-origin: *`). GitHub may serve a copy up to about 5 minutes old.
- Files are about 30 KB each, and 10 KB compressed.

## Defaults Krystal can change

None of these blocks a step.

1. Season numbers count D-I games only, so they can differ from ESPN's season pages when a team has played a non-D-I opponent.
2. The seven Season and Last 5 rows on Overview.
3. Overview opens on Season before tip-off.
4. Recap's player radar opens on `This game vs season`.
5. Percentiles by G, F and C, with 5 games and 100 minutes.
6. Last 5 means the last 5 D-I games: the team's for a team, and the ones they played in for a player.

## Later

Don't build, stub or label these now.

- **Last 10:** 347 of 363 teams had 10 or more D-I games through December 31. **Last 20:** none did; the most was 17. Both are a small change to the script.
- **Conference games only,** once teams have about 5 league games.
- **Season parts on Booth,** including pick 6e there.
- **Hoop Explorer's schedule-adjusted ratings** (Overview and Booth) and **play types** (Players and Booth). I saw no terms on reusing its data, so ask the site's owner before publishing either. Its turnover rate is worked out differently (South Carolina 17.8% there, 14.4% here), so never mix the two in one row.

## What was checked

- A second script, written separately, recalculated every value, rank and percentile in about 30 game files: more than 65,000 numbers, and all matched.
- The app's own code and the daily script agree on the two finished test games: 600 player rates, and all matched.
- South Carolina's and Texas's season numbers match the ones Krystal was shown on January 1.

## Not verified

- A timed run of the job. It ran once on GitHub from its own branch, and the South Carolina at Texas file then loaded from the public address and matched the test file.
- Loading from the published app. The address allows it, but I couldn't open the live site from here.
- The app's tests and build with these files added. I only read the repo and ran its stat functions.
- How often SportsDataverse updates. On January 1 its files were refreshed at 7:55 AM Pacific, with games through December 31. If one comes late, the caption's `through` date shows it.
- The pictures are drawings, not screenshots. Match their content and placement, and use the app's tokens and fonts for the look.
