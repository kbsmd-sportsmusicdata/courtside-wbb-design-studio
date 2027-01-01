# Courtside / WBB: Handoff for the new visuals

**For:** Codex, in a second chat. **Owner:** Krystal. **Date:** 2026-12-23, version 3 (late evening). Version 3 spells out which minutes D9 uses and that D7's zero rule covers rates. Version 2: It corrects one percentage in V1 and explains two rules more fully: free throws after a basket (D8) and rounding (V0). No rule changed.
**Repo:** `courtside-wbb-design-studio`. Checked on Dec 23 with main at `03c5e58` and the fixes at pull request 6 (`41d6982`). Read, not run.

Another Codex chat is working through `HANDOFF-overview-booth-recap_2026-12-23.md`, called **the fixes** here. This file covers the visuals only. You don't need the other one, and none of its tasks are yours. IDs that start with A, B or C are its tasks.

## The plan in one minute

Think of it as building furniture in the garage while the house is being repaired, then carrying it in once each room is finished.

- **Stage 1, start now:** build 12 visuals in new files, on their own branch, fed by two finished games. Look at them on a preview page. Don't change any existing file.
- **Stage 2, later:** place each visual on its screen, once the fix for that screen is on main and Krystal says go.

**Only this game's data.** Everything that compares with past games is in the Later list. Don't build any of it.

## How to use this file

- Work in your own checkout or git worktree, on a branch from `main` named `visuals-<step>`. Never switch branches in the folder the fixes chat uses.
- Pull requests go straight into `main`, one per step, with one commit per task: `visual V1: <summary>`. Check the base branch before you open one. Krystal merges.
- Show your plan before you change code, and stop for Krystal's OK after each step.
- In a new checkout, install the project's own locked packages first. `package-lock.json` must not change.
- Write tests first for anything in `lib/`. Run `node --test tests/`, `npm run lint` and `npm run build` after each task. `npm run build` must pass before a pull request.
- Keep `lib/` pure: no React, fetching or clocks. No invented data. Never hard-code a school's color or logo. Don't add a dependency. Don't deploy.
- If `AGENTS.md` is in the repo, follow it, except where "Where this file and AGENTS.md differ" says otherwise. If it isn't there yet, carry on; the fixes chat adds it.
- **Defaults** are choices Krystal hasn't made herself. They're listed near the end. Build them as written; she can change any of them.

## Files that come with this one

| File | Put it at | Needed from |
| --- | --- | --- |
| `visual-metrics-expected.json` | `tests/fixtures/visuals/` | Step 1 |
| `401915894.json` | `tests/fixtures/visuals/` | Step 1 |
| 12 pictures (`V1.png` to `V8.png`) | `docs/visual-references/` | Step 2 |

`401915894.json` was built from SportsDataverse's copy of ESPN's box score and plays, in the shape of ESPN's game summary. It isn't a raw recording. The fixes branch has its own `401915894-recap.json`, trimmed to three quarters with no shot locations or team stats, so it can't stand in for this one. Leave that file alone.

## File boundary

### Files you may create

| Where | What |
| --- | --- |
| `lib/visuals/` | V0 and its helpers: `input.mjs`, `game-visuals.mjs`, `config.mjs`, `format.mjs` |
| `components/visuals/` | One component per visual, one shared radar, and `visuals.css` |
| `app/visuals-preview/` | The preview page |
| `tests/visuals-*.test.mjs` | Tests. Keep them directly in `tests/`: `tests/index.js` doesn't look in subfolders. |
| `tests/fixtures/visuals/`, `docs/visual-references/` | The files above |
| `docs/HANDOFF-visuals_2026-12-23.md` | This file |

### Files you must not change in stage 1

Every file that already exists. These are the ones the fixes are changing or will change:

- `app/page.tsx`, `app/layout.tsx`, `app/globals.css`
- `components/statpack.tsx`, `components/design-studio.tsx`, `components/post-game-recap.tsx`, `components/game-flow.tsx`, `components/player-box-score.tsx`, `components/team-branding.tsx`, `components/game-option.tsx`
- `lib/statpack.mjs`, `lib/period-recap.mjs`, `lib/recap-rebuild.mjs`, `lib/player-spotlight.mjs`, `lib/display.mjs`, `lib/team-colors.mjs`, `lib/team-branding.mjs`, `lib/game-flow.mjs`, `lib/scoring-momentum.mjs`
- everything already in `tests/` and `tests/fixtures/`
- `package.json`, `package-lock.json` and every config file

You may **import** from these. On Dec 23 V0's numbers came out right from today's `adaptSummary()` on main and from the version on `recap-fix-c1`, so the fixes don't change what you read.

If you think you need to edit one, stop and ask Krystal.

### Shared things, one owner each

| Thing | Owner | What you do until it lands |
| --- | --- | --- |
| Photo, short name and alternate team color, which `adaptSummary()` drops | Visuals | Read them from the raw summary in `lib/visuals/input.mjs` (`athlete.headshot.href`, `athlete.shortName`, `team.alternateColor`). Never edit the adapter, in either stage. |
| Number formatter, `lib/display.mjs` | Fixes (A9) | Import `number` and `percent`. No visual here needs A9's two decimals. Signed whole numbers go in `lib/visuals/format.mjs`. |
| Game score, `lib/player-spotlight.mjs` | Fixes (A7) | It isn't on main yet. Keep a copy of the D3 formula in `lib/visuals/`, and swap it for the import in stage 2. |
| Player list order | Fixes (A7) | Same: away team first, then points, then minutes. Swap for `spotlightPlayers()` in stage 2. |
| Usage chart minimum | Fixes (C3) | Keep D5 in `lib/visuals/config.mjs`. In stage 2, import C3's value instead. |
| Team colors, `lib/team-colors.mjs` | Fixes (C4) | Take colors from `matchupBranding()`, with `'dark'` for Booth. They look washed out today; C4 fixes that inside the function, so your code doesn't change. |
| Styles | Fixes: `app/globals.css`. Visuals: `components/visuals/visuals.css` | Start every class with `cv-`. In stage 1 only the preview page imports your file, because the component tests can't load CSS. |
| `design/tokens.json` | Fixes (C4) | Use the values in D10. Swap them for the token names in stage 2 if the file has landed. |
| `AGENTS.md`, mockup boards, D1 team list | Fixes | Don't add them. |
| Bench points already on Booth's and Recap's Team comparison | Visuals | Leave them until V2 is placed there, then remove them in the same pull request. |
| Booth's layout and reserved space | Fixes (A5) | Nothing. |
| Recap snapshots, `lib/period-recap.mjs` | Fixes (C1) | Nothing. Stage 2 adds V0's result to each snapshot. |

## Stage 1: build them on their own

| Step | Tasks | Pull request |
| --- | --- | --- |
| **1** | V0 and an empty preview page | Numbers first, because everything else reads from them |
| 2 | V1, V2, V6c, V6h | Bars and the bubble chart |
| 3 | V5a, V6b, V5c | Player header, tiles and score bars |
| 4 | V3, V8, V4, V5d, V7a | Radars, sharing one radar component |

Each step needs only what's on main today. A pull request from stage 1 adds files and nothing else, so it can merge at any time without waiting for the fixes. Check that with `git diff --stat main` before you open it.

### Preview page

- Address: `/visuals-preview`. It shows every finished visual, with a switch for the two test games, a switch for light and Booth looks, and buttons for each missing state.
- Wrap it in the app's own `studio` class, and `studio booth` for Booth, so global styles apply the way they will on the real screens.
- It must not appear on the live site. In a production build it returns "not found", and the test games aren't in the browser bundle. Check both with `npm run build`.
- Don't link to it from the app.

### Building each visual

- Each component gets its data and team colors as props. No component fetches, reads browser storage or knows which screen it's on.
- Draw plain SVG or HTML, like today's usage map. Don't use Recharts, though it's installed.
- `app/globals.css` styles `svg[role=group]`, `table`, `button`, `select`, `th` and `td`. Use `role="img"` on charts and your own `cv-` classes, and check both looks.
- Test components the way `tests/a6-score.test.mjs` does, with `tsImport` and `renderToStaticMarkup`.
- Pickers and toggles keep their own state in stage 1. In stage 2 the screen passes in the selected player.

## Stage 2: place them on the screens

**Stage 2 can start when Krystal says these are all on main: A3, A7, C1 and the rest of A9.** On Dec 23 none of them were. A3 and A7 sit on the branch `recap-fix-a3`, C1 is pull request 6 into that branch, and A9 still lacks its two decimals. Check main yourself with git before you start.

Then go screen by screen:

| Screen | Visuals | Must be on main first | Existing files you may then change |
| --- | --- | --- | --- |
| Overview | V6h, V8 | A3, A7, C1, A9 | `app/page.tsx` |
| Players | V1, V5a, V6b, V5c, V4, V5d, V7a, V3 | A3, A7, C1, A9 | `app/page.tsx` |
| Recap | V2, V6h, V1, V5a, V5c, V7a, V8, V3 | A3, A7, C1, A9 | `components/post-game-recap.tsx`, `lib/period-recap.mjs`, `app/page.tsx` |
| Players | V6c | the above, plus C3 | `components/design-studio.tsx` |
| Recap | V6c | the above, plus C3 | `components/post-game-recap.tsx` |
| Booth | V2, V6b, V5d, V3 | the above, plus A5 and C4 | the files A5 creates or changes for Booth |

A2, A4, A8, B1, B2, B3 and C2 don't hold up any visual.

**One chat per file at a time.** The fixes chat will still be editing some of these files. Before each stage 2 pull request:

1. List the open pull requests. If one changes a file you need, wait for it to merge.
2. Start a new branch from the newest `main`.
3. Keep the pull request to one screen, and change only the lines that place the visual.

### Notes for each screen

- **All screens:** feed V0 from `state.boxSummary`, the summary the app holds when scores don't match yet, not from `state.summary`. Show the Updating badge when `boxUpdating` is on. Import `visuals.css` once, in `app/page.tsx`.
- **Players, usage map:** V6c replaces C3's chart in the Usage map view and keeps its team filter. Reuse C3's minimum.
- **Recap:** add V0's result to each snapshot where `lib/period-recap.mjs` makes it, so a saved quarter never recounts. B1 will save its margin series in the same place later; leave that to the fixes chat. Hide a visual when an older saved snapshot has no V0 result.
- **V2 on Recap:** remove `Bench pts` from the `factors` list in the same pull request.
- **V2 on Booth:** remove bench points from Booth's own Team comparison only. Overview and Recap share a different comparison table; leave that one alone.
- **Booth:** A5 sets aside a slot under Team comparison for V2 (shared with B2) and room in Spotlight for V6b, V5d and V3. Spotlight shows one view at a time: `Line` (today's stats, joined by V6b's net rating and On/Off; usage and TS% are already there), `Radar` (V5d) and `Compare` (V3). If B2 is already in the slot when you place V2, add the two-button switch. If not, the fixes chat adds it with B2.
- **If A5 didn't leave the room,** stop and tell Krystal. Don't rearrange Booth.

---

## Part V: New visuals

Krystal picked 13 visuals on Dec 23. Twelve are here, each as its own task. The thirteenth needs data from past games, so it waits in the Later list. **Everything here uses this game's data only.** Don't add a field, fetch, toggle or placeholder for anything else.

The IDs match Krystal's list, so the gaps are visuals she left out.

| Task | Visual | Screens | What it shows |
| --- | --- | --- | --- |
| V1 | Starters vs bench | Players, Recap | Mirrored bars, 9 stats |
| V2 | Points by type | Booth, Recap | Mirrored bars, 5 kinds of points |
| V3 | Two-player radar with a middle ring | Players, Booth, Recap | Rim, corner 3, assists, rebounds, bad passes, turnovers |
| V4 | One-player radar | Players | Assists, rebounds, turnovers |
| V5a | Player header with stat chips | Players, Recap | Photo, team, position, STL, BLK and AST per 40 |
| V5c | Score bars | Players, Recap | Five stats on the this-game score |
| V5d | Round radar | Players, Booth | TS%, steals, blocks, rebounds, On/Off |
| V6b | Stat tiles | Players, Booth | Net rating, On/Off, usage, TS% |
| V6c | Usage vs efficiency | Players, Recap | Usage, TS%, minutes, player names |
| V6h | Shot diet | Overview, Recap | Rim, midrange and 3 |
| V7a | First half vs second half radar | Players, Recap | Scoring, efficiency, playmaking, role load, defense |
| V8 | Two-player radar with a tooltip | Overview, Recap | Scoring, efficiency, playmaking, defense, rebounds, game impact |

**Pictures.** The look Krystal likes is in `docs/visual-references/`, one file per ID (`V1.png`, `V3.png` and so on). Copy the chart type and layout only. The names, numbers, titles, logos and colors in those pictures belong to other projects. V6b and V6h are picked for their stats only, so their pictures don't set the look.

**Where each one goes in stage 2**

- **Overview:** V6h under Head to head, then V8.
- **Players, By team:** V1 under the two box scores.
- **Players, Usage map:** V6c replaces the chart that's there.
- **Players, player panel:** opens when a player is selected in any Players view. Top to bottom: V5a, V6b, V5c, V4, V5d, V7a. V3 follows under the heading "Compare two players".
- **Booth:** V2 under Team comparison. V6b, V5d and V3 inside Spotlight.
- **Recap:** a team section (V2, V6h, V1), then V6c, then a player section with one picker (V5a, V5c, V7a), then a compare section with one pair of pickers (V8, V3).

**Expected values.** `tests/fixtures/visuals/visual-metrics-expected.json` holds every number used in the checks below, for two finished games: 401918851, whose raw file is already in `tests/fixtures/`, and 401915894 (IU Indianapolis, IUIN, 60 at South Dakota State, SDST, 68). Test V0 to V8 against that file. If the app disagrees with it, stop and report it; don't change the file to pass.

### V0. Shared numbers behind the visuals

**Do:** two pure modules.

`lib/visuals/input.mjs` turns the app's data into one shape. It takes the model from `adaptSummary()` plus the raw summary, for the photo, short name and alternate color. It must accept players from two places: today's adapter, which gives shooting as text (`fg: '7-12'`), and C1's rebuilt recap box, which gives numbers (`fgm`, `fga`). Watch the old names: `ppg`, `rpg`, `apg`, `to` and `pitp_pg` are this game's totals, not averages. The adapter rounds TS% and usage, so work them out again from the counts.

`lib/visuals/game-visuals.mjs` takes that shape, the plays and an optional last quarter, and returns:

1. **Play counts** per player and team (D8): rim, midrange, 3 and corner 3 makes and attempts, bad-pass turnovers, second chance points, paint points.
2. **Lineups** (D9): seconds on court, plus/minus, net rating, On/Off, and box counts split by half.
3. **This-game scores** (D7) for every qualified player.

Rebuild it from the full plays list every time. For a `rebuilt` recap snapshot (one the app had to recount after missing a quarter break), pass the last quarter: use plays up to its end, and use seconds on court from D9 for per-40 numbers instead of the box score's minutes. If the lineups aren't clean there, return no scores or per-40 numbers, so V3, V5a's chips, V5c, V6c, V7a and V8 hide. For a `score_only` snapshot, return nothing, and every V visual hides.
**Check:** both games match `visual-metrics-expected.json`: whole numbers and scores exactly, rates to 0.001. For values the file rounds to one decimal (V1's percentages, minutes in each half), compare your unrounded number to within 0.06. The file rounds exact halves up, so 31.25 is 31.3. Report every mismatch in one run instead of stopping at the first. `through_Q3_rebuilt` in that file matches when you pass quarter 3, with court minutes to 0.01. Removing one substitution play turns the lineups unclean and hides net rating and On/Off. The same input twice gives the same result, and neither input is changed.

### V1. Starters vs bench (Players, Recap)

**Do:** two side-by-side groups, Starters and Bench. In each, away bars grow left and home bars grow right from a middle column of labels, in team colors, with the value at the end of each bar.
**Stats:** PTS, REB, AST, STL, BLK, TOV, FG%, 3P%, FT%. Add up the players' box rows, using the starter flag. Percentages come from the added makes and attempts, never from averaging players.
**Scale:** each stat has its own scale, shared by all four bars in that row. The three percentages run 0 to 100. Say under the chart: `Compare bars within a row, not between rows.`
**Note under the chart:** `Team rebounds and team turnovers aren't credited to a player, so these can add up to less than the team total.`
**Missing:** a team without exactly 5 starters hides the chart and shows `Starters aren't listed yet`. No attempts gives `—` and no bar.
**Check:** event 401915894 at Final:

| | IUIN starters | IUIN bench | SDST starters | SDST bench |
| --- | --- | --- | --- | --- |
| PTS | 44 | 16 | 40 | 28 |
| REB | 23 | 4 | 24 | 11 |
| AST | 11 | 1 | 14 | 4 |
| STL | 9 | 1 | 3 | 1 |
| BLK | 1 | 0 | 6 | 1 |
| TOV | 14 | 1 | 14 | 1 |
| FG% | 35.1% | 46.2% | 40% | 52.6% |
| 3P% | 31.3% | 42.9% | 25% | 55.6% |
| FT% | 65% | 50% | 57.1% | 75% |

### V2. Points by type (Booth, Recap)

**Do:** mirrored bars, away left and home right, one row per type. This replaces the rings in the picture: Krystal allowed another chart type, and bars let all five rows share one scale.
**Stats:** points in the paint, fast break points and points off turnovers from ESPN's team box (`pointsInPaint`, `fastBreakPoints`, `turnoverPoints`); second chance points counted from plays (D8); bench points (points from players who didn't start, already `bench_points` on the adapter's team).
**Scale:** one scale for all rows, from 0 to the largest value shown.
**Note:** `These overlap, so they don't add up to the final score.` Mark second chance points `counted from plays`.
**Repeats:** bench points also appear in Team comparison on Booth and Recap. Stage 2 removes them there.
**Missing:** a missing value shows `—` with no bar. In a `rebuilt` snapshot, paint points come from plays (D8), and fast break and off turnovers show `—`.
**Check:**

| Event | Team | Paint | Second chance | Fast break | Off turnovers | Bench |
| --- | --- | --- | --- | --- | --- | --- |
| 401915894 | IUIN | 22 | 5 | 5 | 15 | 16 |
| 401915894 | SDST | 30 | 7 | 10 | 16 | 28 |
| 401918851 | FGCU | 18 | 8 | 18 | 11 | 19 |
| 401918851 | SC | 70 | 33 | 29 | 19 | 46 |

### V3. Two-player radar with a middle ring (Players, Booth, Recap)

**Do:** a six-sided radar with two players and a dashed ring at 50. Follow the radar rules (D10).
**Axes:** Rim (rim makes), Corner 3 (corner 3 makes), Assists, Rebounds, Bad-pass turnovers, Turnovers. All per 40 minutes, as this-game scores (D7). The two turnover axes are flipped, so farther out means fewer. Label them `Low bad passes` and `Low turnovers`.
**Ring:** 50 is the middle player in this game. Label it `Middle player, this game`.
**Players:** two pickers, each listing the away team first, then players by points, then minutes. Start with each team's top game score. Two players from one team are allowed.
**Tooltip:** the raw count and the score, like `Rim: 7 of 9 made · score 97`.
**Check:** event 401915894, Brooklyn Meyer vs Hailey Smith: Rim 97 and 90, Corner 3 0 and 0, Assists 37 and 97, Rebounds 90 and 37, Low bad passes 77 and 37, Low turnovers 47 and 10.

### V4. One-player radar (Players)

**Do:** the V3 look, dashed ring at 50 included, for the selected player alone.
**Axes:** Assists, Rebounds and Low turnovers, per 40 minutes, as this-game scores.
**Check:** event 401915894, Audrey Shindelar: 83, 97, 63.

### V5a. Player header with stat chips (Players, Recap)

**Do:** a round photo, the team and position on one line, the player's name large, then three chips: `STL/40`, `BLK/40` and `AST/40`.
**Stats:** photo from `athlete.headshot.href` in the raw summary (V0's input). Per 40 = stat × 40 / minutes, one decimal at most.
**Missing:** only about half of players have a photo. With no photo, or one that fails to load, show initials on the team color. The chips wait until Q2 starts and the player has the minutes in D7; until then each shows `—`. Leave out the picture's "Final accuracy" badge.
**Check:** event 401915894, Meyer: 1.4, 5.5 and 2.8. A broken photo link shows `BM`.

### V5c. Score bars (Players, Recap)

**Do:** one horizontal bar per stat, with its name above the left end and its score above the right end. The fill runs from `accent` to `accent-text`; the track uses `border` (D10).
**Stats:** Krystal picked this one for its look only. Default: TS%, AST%, TOV% (flipped, labeled `Low TOV%`), RIM% and DREB%, as this-game scores. Formulas are in D3.
**Scale:** 0 to 100. Show the plain score, like `90`, never `90th`. Caption: `Compared with players in this game`.
**Check:** event 401915894, Shindelar: TS% 73, AST% 90, Low TOV% 82, RIM% 94, DREB% 83.

### V5d. Round radar (Players, Booth)

**Do:** a radar on circular gridlines, one player, filled. No ring at 50.
**Axes:** TS%, Steals, Blocks and Rebounds (per 40), and On/Off, as this-game scores. The picture's Scalability axis isn't part of Krystal's pick.
**Check:** event 401915894, Meyer: 81, 53, 97, 90, 97.

### V6b. Stat tiles (Players, Booth)

**Do:** four tiles in a row: Net rating, On/Off, Usage and TS%. Below 480 px, two by two.
**Stats:** net rating and On/Off from D9, shown as signed whole numbers (`+34`, `-29`, `0`). Usage and TS% from the box (D3).
**Note:** `Net rating and On/Off swing a lot in one game.` In 500 games tested, half of all players landed outside -27 to +34 in On/Off, so never write a headline or on-air line from either one.
**Missing:** net rating needs 10 minutes played by the box score; On/Off also needs 5 minutes off (D9). Below that, or with unclean lineups, show `—`.
**Check:** event 401915894: Meyer `+34`, `+83`, `19.5%`, `74.2%`. Shindelar `0`, `-29`, `28.4%`, `66.6%`.

### V6c. Usage vs efficiency (Players, Recap)

**Do:** a new component, `components/visuals/usage-efficiency.tsx`. Keep what today's usage map does well: team colors, circles and diamonds, and selecting a player.

- Usage across, TS% up, bubble area by minutes, with dashed guide lines at the average of the players shown.
- **Names on the bubbles.** Use the full name where it fits. Otherwise use the first initial and last name (ESPN's `shortName`, like `J. Hall`). If two labels would touch, move one or drop it. Keep the top 3 by game score first, then players farthest from the guide lines, then those with more minutes. Every bubble also shows its name on hover, tap and focus.
- **Team colors and logos.** Color each bubble with its team's color. Keep circles for the away team and diamonds for the home team, so color is never the only clue. Logos go in the legend only: at bubble size they'd be too small to read and would crowd the names.
- Minimum: D5. Count the players left out in a note.

**Check:** event 401915894 at Final shows 13 players, and Julia Hall and Maggie Hartwig are among those left out. At 1440 px and at 390 px, no two labels overlap.

### V6h. Shot diet (Overview, Recap)

**Do:** one stacked bar per team, 100% wide: rim, midrange and 3. Write each part's share and makes-attempts, like `Rim 50% · 11-25`. Use three strengths of the team color, with the label on or beside each part. Krystal picked this for its stats, so the look is a suggestion.
**Stats:** share of field goal attempts by zone (D8).
**Missing:** hide before the first shot. If the counted shots differ from the box score's attempts, say so: `From 58 of 60 shots`. Rounded shares can total 99 or 101; the bar uses exact shares.
**Check:**

| Event | Team | Rim | Midrange | 3 |
| --- | --- | --- | --- | --- |
| 401915894 | IUIN | 50% · 11-25 | 4% · 0-2 | 46% · 8-23 |
| 401915894 | SDST | 44% · 15-26 | 14% · 2-8 | 42% · 9-25 |
| 401918851 | FGCU | 37% · 9-22 | 17% · 3-10 | 47% · 7-28 |
| 401918851 | SC | 43% · 24-39 | 33% · 15-30 | 24% · 8-22 |

### V7a. First half vs second half radar (Players, Recap)

**Do:** a five-sided radar for one player with two shapes, `First half` and `Second half`. A button for each turns it on or off; one always stays on. Overtime counts in the second half.
**Axes:** Scoring (PTS per 40), Efficiency (TS%), Playmaking (AST per 40), Role load (usage), Defense (STL + BLK per 40).
**Scale:** score each half against the qualified players' full-game rates so far (D7), so the two halves share one scale. Count players below, plus half of those tied, out of the qualified players; the half itself isn't added to that group. Minutes and counts for each half come from D9.
**Missing:** a half needs 5 minutes on court; otherwise its button is off and says `Under 5 minutes`. Before Q3 starts, show the first half alone. Unclean lineups hide the chart.
**Check:** event 401915894, in axis order: Hailey Smith first half 87, 62, 40, 87, 0; second half 87, 46, 100, 100, 80. Meyer first half 87, 100, 40, 53, 100; second half 53, 62, 33, 53, 80.

### V8. Two-player radar with a tooltip (Overview, Recap)

**Do:** a six-sided radar with two filled shapes, a legend and a tooltip on each point. No ring at 50.
**Axes:** Scoring (PTS per 40), Efficiency (TS%), Playmaking (AST per 40), Defense (STL + BLK per 40), Rebounds (per 40) and Game impact (game score, not per 40), as this-game scores.
**Tooltip:** the stat behind the axis and the score, like `Playmaking: 5 assists · score 97`.
**Players:** as in V3.
**Check:** event 401915894 opens on Hailey Smith (IUIN) vs Audrey Shindelar (SDST). Smith: 83, 58, 97, 70, 37, 83. Shindelar: 97, 73, 83, 57, 97, 97.

---

## Part D: Rules the visuals share

D numbers match the fixes handoff where a rule appears in both, so D1, D4 and D6 are missing on purpose. D7 to D10 exist only here.

### D2. Late and missing data

- The app polls every 30 seconds. While box stats wait for the score to match, hold the last version and show the Updating badge.
- Missing is not zero. Show the app's missing mark, `—` from `lib/display.mjs`, and 0 only when the feed sends 0.
- Rebuild play-based stats from the full plays list on every poll. ESPN edits and removes plays after sending them.

### D3. Formulas

| Name | Formula |
| --- | --- |
| Possessions | FGA − OREB + TO + 0.475·FTA |
| TS% | PTS / (2 × (FGA + 0.44·FTA)) |
| Usage | (FGA + 0.44·FTA + TO) × (team MIN / 5) / (MIN × (team FGA + 0.44·team FTA + team TO)) |
| Game score | PTS + 0.4·FGM − 0.7·FGA − 0.4·(FTA − FTM) + 0.7·OREB + 0.3·DREB + STL + 0.7·AST + 0.7·BLK − 0.4·PF − TO |
| AST% | AST / ((MIN / (team MIN / 5)) × team FGM − FGM) |
| TOV% (player) | TO / (FGA + 0.475·FTA + TO) |
| RIM% | Rim makes / rim attempts (D8) |
| DREB% | DREB × (team MIN / 5) / (MIN × (team DREB + opponent OREB)) |
| Per 40 | stat × 40 / MIN |
| Elapsed seconds | (period − 1) × 600 + (600 − clock). Overtime: 2400 + 300 for each finished OT + (300 − clock) |

Team TO is ESPN's `totalTurnovers` (the adapter's `to`), which includes team turnovers. A zero denominator gives `—`, never 0% or an error.

### D5. Usage map minimum

A player needs a quarter of the game time played so far, overtime included, and 3 true shot attempts (FGA + 0.44·FTA). That is 2.5 minutes at the end of Q1, 5 at the half and 10 at the end of regulation.

### D7. This-game score (0 to 100)

Every radar and score bar uses this. It compares a player only with players in the same game.

1. **Qualified:** the player has at least a quarter of the game time played so far, overtime included. That is minutes only; the shot minimum in D5 doesn't apply here.
2. **Score:** `100 × (qualified players below + half of those tied, the player included) / qualified players`. Round half up. 50 is the middle player.
3. **Lower is better** (turnovers, bad-pass turnovers, TOV%): `100 − score`.
4. **Zeros:** in a higher-is-better stat, a value of exactly 0 scores 0, and that includes the rates (TS%, AST%, RIM%, DREB%). In a lower-is-better stat (turnovers, bad-pass turnovers, TOV%), 0 scores 100. This doesn't apply to On/Off or game score, where 0 is an ordinary value. Without this rule, a player with no blocks could score near 40 because half the game has none. Zeros still count in everyone else's ranking.
5. **Rates:** counting stats use per 40 minutes. Rank on unrounded values. Show raw counts in tooltips.
6. **Small samples:** TS% needs 3 true shot attempts, TOV% needs 3 of (FGA + 0.475·FTA + TOV), and RIM% needs 3 rim attempts. Under that, the stat is `—` and the player is left out of its ranking.
7. **Timing:** hide scores until Q2 starts, and whenever fewer than 5 players qualify. Show `Scores start in Q2`.

Never call this a percentile on screen. Playmaking, Defense, Role load, Rim and Corner 3 are Courtside's own definitions; give each a one-line explanation in its tooltip. Defense counts only steals and blocks, so it misses on-ball defense.

> **Note, added 2026-12-30:** the V5c card is titled `Standing in this game`, and its caption adds `Out of 100, not percentages. 50 is the middle player.`

### D8. Counts from plays

| Count | Rule |
| --- | --- |
| Rim | Play type `LayUpShot`, `DunkShot` or `TipShot` |
| 3 | `pointsAttempted` is 3 |
| Midrange | Every other field goal attempt |
| Corner 3 | A 3 with the shot's `x` at least 20 from 25, and `y` at 5 or less. The feed's `x` runs 0 to 50, with the hoop at `x` 25, `y` 0. |
| Bad-pass turnover | A turnover play whose text has "bad pass", in any case. The text can contain a line break. |
| Paint points | From the team box. Only for `rebuilt` snapshots: made twos that are rim shots, or taken within 6 of `x` 25 with `y` at 14 or less. |

**Second chance points.** After a play of type `Offensive Rebound`, team rebounds included, that team's points count until one of these:

- it makes a field goal (count it, and count a made `1 of 1` free throw by that team at the same clock, even with a foul, substitution or timeout listed in between);
- it makes its last free throw of the trip;
- it turns the ball over;
- the other team gets a defensive rebound, shoots a field goal or scores;
- the quarter ends.

Nothing else ends it: not a foul, substitution, timeout, block or a missed shot by the same team. `Dead Ball Rebound` doesn't start one.

In event 401918851, two of South Carolina's 33 points are free throws like that: Alicia Tournebize at Q2 9:05 and Jerzy Robinson at Q4 7:51.

Use the box score for every full-game stat it has. Counting from plays runs about 2% low on assists.

### D9. Lineups, net rating and On/Off

1. Start from each team's 5 starters and follow the `Substitution` plays (`subbing in`, `subbing out`) in the feed's own order. Rebuild from the full list on every poll.
2. **Clean** means both teams have exactly 5 players on court whenever the clock runs. If not, hide net rating, On/Off and V7a for the game.
3. **Possessions on court:** each team's FGA − OREB + TO + 0.475·FTA while the player is on, averaged across the two teams. Team rebounds and team turnovers count.
4. **Net rating** = 100 × (points for − points against while on) / possessions on court. Needs 10 minutes on, by the box score.
5. **On/Off** = net rating while on − the team's net rating while off. Needs 10 minutes on by the box score, and 5 off (game minutes so far minus box minutes). For a `rebuilt` snapshot, use seconds on court for both limits.
6. Use the box score's minutes for full-game per-40 rates. Use seconds on court for each half and for `rebuilt` snapshots.

### D10. Chart rules for every V visual

- **Radars:** 0 in the center, 100 at the edge, light gridlines, a dot on each axis. The first player is a solid line with filled dots, the second a dashed line with hollow dots, so color is never the only clue. Use team colors. When both players are teammates, the second uses the team's alternate color, passed through `singleTeamColors()`, then `team-neutral`.
- **Missing axis:** gray out its label with `—` and draw no dot. Never plot a missing value at 0. With fewer than 3 axes left, hide the radar and show `Not enough minutes or shots yet`.
- **Tooltips** open on hover, tap and keyboard focus. Each chart has a `Show numbers` table with the same values.
- **Numbers:** `number` and `percent` from `lib/display.mjs`: whole numbers show no decimal, everything else shows one. Scores, net rating and On/Off are whole numbers.
- **Late data:** hold the last version with the Updating badge (D2). A refresh never changes the players someone picked.
- **Team colors** come from `matchupBranding()`: `accent` for lines and dots, `color` for fills, `ink` for text on a fill.
- **Other colors** go in one block at the top of `visuals.css`, with the values below. Use the app's Inter font for text.
- **Size:** readable at 390 px wide, with no text under 12 px.

| Color | Light | Booth |
| --- | --- | --- |
| Panel | `#FFFFFF` | `#16293A` |
| Text | `#1B3A52` | `#E9EEF0` |
| Muted text | `#4F6D7A` | `#9FB3BD` |
| `border` and gridlines | `#C5CDD1` | `#22394C` |
| `accent` | `#C88F5A` | `#C88F5A` |
| `accent-text` | `#8A5F35` | `#E3B98F` |
| `team-neutral` | `#4F6D7A` | `#C9D5DB` |

---

## Later: needs data from past games

Krystal picked these too, then moved them to a later version. **Don't build, stub or label any of them now.**

- **Percentile vs peers** (pick 6e: TS%, AST%, TOV%, RIM%, DREB% against similar players, on Players, Booth and Recap).
- **V7a and V8 against the season,** beside this game.
- **Where the data could come from:** Krystal's Player Intel repo has some season stats for D-I players with ESPN IDs (usage, turnover rate, assist and rebound rates) but not TS%, AST%, RIM% or DREB%. SportsDataverse can fill those.

## Defaults Krystal can change

None of these blocks a step. Build them as written until she says otherwise.

1. **V5c's five stats.** She picked its look only, so it uses the five stats from her "Percentile vs peers" pick, scored within this game.
2. **Screens she left open:** V1 on Players and Recap, V2 on Booth and Recap, V4 on Players.
3. **V6h's look** (one stacked bar per team), since she picked only its stats.
4. **Definitions** in D7 to D9: who qualifies, what counts as rim, corner 3, playmaking, defense and second chance.
5. **Where each visual sits** on its screen.
6. **Order of the steps** in stage 1.
7. **Colors in D10,** from a starter set she hasn't approved.

**Merges to consider, not built.** Every visual is its own task because Krystal hasn't agreed to combine any. These overlap:

- V3 and V8: one compare chart with a switch between two sets of axes.
- V4, V5d and V7a: one player radar with a view menu.
- V5a, V6b and Booth's Spotlight: one player card used on every screen.

## Where this file and AGENTS.md differ

Follow this file on these. If you find another conflict, stop and ask.

| Topic | AGENTS.md | This file |
| --- | --- | --- |
| Decimals | Ratings show one decimal | Net rating, On/Off and scores show whole numbers |
| Missing mark | `–` | `—`, as the app does now |
| ESPN paths | Only the adapter reads them | `lib/visuals/input.mjs` also reads three: photo, short name, alternate color |
| Field names | The adapter renames `ppg` to `pts` and so on | The app still uses the old names. `input.mjs` renames them for the visuals only. |
| Colors | Tokens only | The D10 values, until `tokens.json` is in the repo |
| Usage chart minimum | One value | Two copies until stage 2 |

## Not verified

- The app running. This is based on reading the code and on a trial version of V0's math, which matched every expected number on both games.
- How a production build hides the preview page in this framework.
- Booth's space, which A5 hasn't built yet.
- Second chance points have no official ESPN number to compare with. The rule matched SportsDataverse's own count exactly in 86% of this season's D-I games, and within 2 points in 97%.
- Lineups: every substitution lined up in 97% of this season's D-I games. The rest hide net rating and On/Off.
- Overtime games and games in progress. Both test games are finished, in regulation.

> **Note, added 2026-12-30:** the owner approved a slimmer Overview that replaces the stage 2 placement above. Order: score, tabs, Head to head (paired bars, nine rows), lead tracker with a line of facts, then shot diet beside On-air lines. The two-player radar (V8), Scoring runs and Full team comparison left Overview. Fetch times, the Final note and the session log download are in Feed status.

> **Note, added 2026-12-31:** under the Overview lead tracker, "run now" needs at least 5 unanswered points (owner's rule). The run and drought "now" lines show only while play is in progress, not at halftime or between quarters.
