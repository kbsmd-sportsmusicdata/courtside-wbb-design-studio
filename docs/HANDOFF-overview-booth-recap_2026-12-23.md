# Courtside / WBB: Handoff for Overview, Booth mode, Recap and two shareable visuals

**For:** Codex. **Owner:** Krystal. **Date:** 2026-12-23. **Replaces:** the 2026-12-19 version.
**Reviewed on:** the Design Studio Site (`courtside-wbb-design-studio`): finished games on Dec 21, three live games on Dec 22.
**Main test game:** IU Indianapolis at South Dakota State, event 401915894, Final 60-68.
**Design reference:** the "Courtside WBB: Layout Explorations" canvas. Booth mode is board `Overview-B-Console`. The two visuals are the four `Viz-*` boards. Their source belongs in `docs/mockups/`; check that it has been copied in before you start A5, B1 or B2.

## How to use this file

- Follow `AGENTS.md`. Write tests first for any `lib/` change, then run `node --test tests/` and `npm run build` after each task. Keep `lib/` pure. No invented data. Don't change code during a live test.
- One commit per task, named by its ID: `recap-fix A6: <summary>`, `share B1: <summary>`.
- Task IDs keep their Dec 19 numbers. C1 to C4 are new.
- **[Waiting]** marks a rule that also sits in the Courtside data contract as a suggestion Krystal hasn't accepted yet. Build it as written here. If she changes it, the contract wins.
- Shared formulas and rules are in Part D, so you don't need the contract open.

## Build order (suggested, not yet confirmed by Krystal)

| Step | Tasks | Why here |
| --- | --- | --- |
| 1 | A6 | Booth can show two different scores at once, so a wrong number could reach the air |
| 2 | A1 | Status label |
| 3 | A9, A3, A7 | Quick display fixes |
| 4 | C1 | Recap is missing its stats after a missed quarter break |
| 5 | C2, C3 | Hide non-D1 games; usage map minimum |
| 6 | A5 with C4 | Booth console, with its colors |
| 7 | B1 | Lead tracker; also finishes A2 |
| 8 | A8, then A4 | Both need B1's margin series |
| 9 | B2, then B3 | New features |

Stop for a quick review after step 3 if Krystal asks for a checkpoint.

---

## Part A: Fixes

### A1. Overview: status label uses ESPN's raw text (P1)

**Seen (Dec 22, live):** `1:46 - 4th` and `End of 4th`. Before tip-off: `12/22 - 11:00 AM EST`. Final already reads `Final` with no clock.
**Do:** the score panel, normal and Booth, reads `label` from `readGameState()` in `lib/game-state.mjs` and never prints `shortDetail`. Live games show the red live pill from the mockup. [Waiting]
**Check:** `4:54 - 4th` renders `Q4 · 4:54`; `End of 3rd` renders `End Q3`; halftime renders `Half`; overtime uses `OT`, `2OT`; Final renders `Final` with no clock.

### A2. Overview: running score stops at the last finished quarter (P1, partly done)

**Seen (Dec 22, live):** the line now reaches the current score in the middle of a quarter, in all three games. The dot at its end is missing, and so is the lead tracker that replaces this chart.
**Do:** nothing on its own. B1 finishes it.
**Check:** covered by B1. At Q4 4:54 with the score 47-56, the last point is at 2106 elapsed seconds.

### A3. Overview: Head to head header misaligned (P2)

**Seen:** `Stat` sits to the right of the stat names, in Overview and in Booth mode.
**Do:** three equal tracks (away value, stat, home value). Align each header with its column: away right, stat centered, home left, as on board `Overview-C-Mirror`.
**Check:** the `Stat` header and the stat names share one center line at every width.

### A4. Overview: on-air lines are box score totals (P2)

**Seen:** `IU Indianapolis · 60 points, 32 rebounds, 12 assists.`
**Do:** build up to three lines from rules, with no free text. Skip a line whose rule doesn't fire, and never fill it with box totals. [Waiting]

1. **Margin story:** the wire-to-wire lead, the largest lead or the closest gap. Example: `South Dakota State has led for 99% of the game; IUIN got within 1 at Q3 5:46.`
2. **Run or drought in progress:** a run of 8 or more that is still open, or a current drought of at least 3 minutes. Example: `IUIN has gone 3:40 without scoring.`
3. **Top scorer:** `Audrey Shindelar · 17 PTS on 66.6 TS%`. Drop the TS% for a player under the usage map minimum (D5). A tie on points goes to the higher game score.

Each line has a Copy button that reads "Copied" for 2 seconds.
**Check:** event 401915894 at Final gives line 1 and line 3 and no box totals. Shindelar and IUIN's Hailey Smith both scored 17, and Shindelar has the higher game score (14.9 to 12.1). A 2:59 drought gives no line; 3:00 does.

### A5. Booth mode is Overview in dark colors, not the producer console (P1)

**Seen:** the Overview layout on a dark background, with no games rail, compact score strip, Edge column or team markers on plays.
**Do:** build the console from board `Overview-B-Console`. [Waiting]

- **Games rail (left):** date, filters (Live, Final, Ranked) and the games list with a live marker. Selecting a game switches the console. The D1 filter (C2) runs first.
- **Score strip (top):** team color bars, scores, status label, seconds since the last good scoreboard and summary fetches, Refresh, Exit booth. Either fetch older than 75 seconds shows the Updating badge. No quarter scores here.
- **Column 1, Team comparison:** FG, 3PT, FT, eFG%, TS%, TOV%, OREB%, rebounds (offensive/defensive), assists, turnovers, bench points and possessions (per team, `team_poss`), with an Edge chip. The higher value gets the edge, except TOV% and turnovers, where lower wins. Equal reads `Even`. Possessions never get an edge. Chip text is white or `#0F1E2B`, whichever contrasts more. Edges stay hidden until Q2 starts.
- **Column 2:** Quarter splits as bars, then Runs and droughts, then Spotlight.
- **Column 3, Play feed:** newest first, with the period, clock, text and a marker in the team's color. A play with no team gets a neutral marker.
- **Kept from the contract:** Foul watch, Scoring drought and Win probability. The mockup doesn't show them. Suggested spots: Foul watch and Scoring drought under Runs and droughts, Win probability in the score strip.
- **Not built:** Current run, Hot hand, Stat lines ready to read, Play ticker and the Four factors strip. Krystal agreed to drop these from Booth.
- **Later:** leave room for B1 and B2, which also appear in Booth mode.
- Below 1100 px, the rail collapses to a game select above the strip.

Rules for the three kept panels:

| Panel | Shows | Missing |
| --- | --- | --- |
| Foul watch | Players with 3 or more fouls, team fouls this quarter and the bonus. The bonus starts at the opponent's 5th team foul of the quarter; overtime carries over Q4's count. | No plays: keep the player list and hide the bonus line |
| Scoring drought | Time since a team's last point of any kind, only at 3:00 of game clock or more | No plays: hide |
| Win probability | ESPN's latest home and away percents, as whole percents | Not sent: hide, with no placeholder |

**Check:** no element appears twice on the screen. Every panel has a live, late and missing state.

### A6. Booth mode: quarter scores shown twice, from two feeds (P1, was P2)

**Seen (Dec 22, live):** at Q3 7:33 of Saint Mary's at Boise State, the header and its quarter cells had Boise State at 46 while Quarter splits and the Points row already had 49. The next refresh fixed it. The header reads the scoreboard feed; Quarter splits and the Points row read the summary feed. In two other games the Points row trailed the header instead. The app also shows "Scores differ between feeds" before tip-off, when the header has 0 and the quarter cells are blank.
**Do:**

1. In Booth mode, remove the header's quarter table and keep Quarter splits. It stays a table for now and becomes bars in A5.
2. Quarter splits reads the same quarter cells as the header, from the same response. This is the change from Dec 19, which kept Quarter splits on its own feed.
3. The Points row reads the header score, in Overview and in Booth mode.
4. Follow the one-source score rule (D1) everywhere a score or quarter cell appears. [Waiting]
5. When the box score's points don't match the header, hold the other box stats and show the Updating badge.
6. Change the notice to `Scores differ between feeds. Box stats are catching up.` Show it only once the game has started and both feeds have a score.

**Check:** scoreboard 46 and summary 49 renders 46 in the header, Quarter splits and the Points row, with the Updating badge on the box stats. Scoreboard 49 and summary 46 renders 49 in all three. A pregame payload with 0 and blank cells shows no notice.

### A7. Booth mode: spotlight player list mixes the teams (P2)

**Seen:** one list with both teams, sorted by points. The default pick is a top scorer, as asked.
**Do:** one `<optgroup>` per team, away first, players sorted by points, then minutes. Keep the game's top scorer as the default, with the same tie rule as A4. Use the same order wherever a player picker appears. A refresh never changes the player someone picked.
**Check:** event 401915894 lists IUIN's players before SDST's. After a pick, two refreshes keep it.

### A8. Recap: first storyline is a label, not a finding (P2)

**Seen:** `South Dakota State by 8`. The app's own numbers show IU Indianapolis never led.
**Do:** use the Momentum rules (D4) for the first card. The Ball security and Efficiency cards have no headline rules yet, so hide them until Krystal adds some. [Waiting]
**Check:** event 401915894 through Q3 gives `South Dakota State has led wire to wire; IUIN got within 1.` At Final it reads `South Dakota State led wire to wire; IUIN got within 1.`

### A9. Decimals on whole numbers (P3)

**Seen:** `31.0 MIN` and `24.0 MIN` in the recap, `32.0` in the player tables, and `46.0%`.
**Do:** one shared formatter, used in tables, cards and exports. Whole numbers never show a decimal, percentages included: `22 MIN`, `9`, `46%`. Other values keep one decimal (`29.6`). Two exceptions keep two decimals: points per shot or possession (`1.03`) and free throw rate.
**Check:** `22.0` gives `22`, `46.0%` gives `46%`, `63.14` gives `63.1`, and points per shot `1.0339` gives `1.03`.

---

## Part B: Two shareable visuals

Both use data the app already pulls. Each appears in the app and exports as an image.

### B1. Lead tracker (Overview hero, Recap, Booth mode)

The score margin by game clock, from scoring plays. It replaces the running-score chart. [Waiting]

- A step line with a filled area for the margin (home minus away), in each team's color on its side of zero. Keep the trailing team's side even if they never lead, and label it `IUIN lead ↓ (never happened)`.
- Quarter gridlines with Q labels, and a dashed line at halftime. Overtime segments are half width.
- Shaded bands for runs of 8 or more unanswered points, labeled like `IUIN 8–0`.
- Up to three dot callouts: the largest lead, the closest gap after it, and the current score (`Q4 · 4:54 +9`) or `Final +8`. The last point is always the header score at the current clock.
- Stat tiles: largest lead, closest gap, lead changes, longest drought.
- Live: redraw on each refresh. Recap: use the margin series saved in the snapshot, so save it with the snapshot.
- No plays: hide the chart and keep the line score. Largest lead and lead changes can still come from the team box (`largestLead`, `leadChanges`).

**Check:** a unit test on event 401915894's scoring plays gives:

| Value | Expected |
| --- | --- |
| Largest lead | SDST +12 at Q1 1:58 |
| IUIN runs | 8–0 from Q2 4:58 to 2:27, and 8–0 from Q2 0:21 to Q3 7:28 |
| Closest gap | 1 at Q3 5:46 |
| Lead changes | 0 |
| Longest drought | SDST 4:31, from Q2 0:49 to Q3 6:18 |
| Share of the game led | SDST 99% |
| Final margin | +8 |

ESPN's team box agrees on the largest lead, lead changes and the 99%. The other values come from the mockup's own chart. If the plays disagree with one, stop and report it; don't change the test to pass.

### B2. Where the margin came from (Recap, Booth mode)

Diverging bars that split the margin into five parts that add up exactly to the score margin. [Waiting]

```
k                  = 0.475                          same factor as every possession count
team_poss          = FGA − OREB + TO + k·FTA        per team
PPS                = (PTS − FTM) / FGA              per team
avgFGA             = (FGA_home + FGA_away) / 2
avgPPS             = (PPS_home + PPS_away) / 2

Shooting           = (PPS_h − PPS_a) × avgFGA
Offensive rebounds = (OREB_h − OREB_a) × avgPPS
Turnovers          = −(TO_h − TO_a) × avgPPS
Free throws        = (FTM_h − FTM_a) − k·(FTA_h − FTA_a) × avgPPS
Extra possessions  = (team_poss_h − team_poss_a) × avgPPS
Sum                = PTS_h − PTS_a                  exact; assert in a test
```

FGA comes straight from the box. TO is `totalTurnovers`, which includes team turnovers.

Values for event 401915894, worked out from ESPN's final box:

| Part | Box numbers (SDST vs IUIN) | Exact | Shown |
| --- | --- | --- | --- |
| Shooting | 1.03 vs 0.92 points per shot | 6.21 | +6 SDST |
| Offensive rebounds | 12 vs 8 | 3.91 | +4 SDST |
| Extra possessions | 69 vs 67 | 1.73 | +2 SDST |
| Turnovers | 17 vs 15 | −1.95 | +2 IUIN |
| Free throws | 7-11 vs 14-22 | −1.90 | +2 IUIN |
| **Total** | 68 vs 60 | **8** | **SDST +8** |

- Show whole points. If the rounded parts miss the margin (by 1 fairly often, by 2 rarely, never more), adjust the largest part by the difference and say "rounded" in the method line.
- Sort the bars by size within each side, largest first. Put a method line under the chart, in plain words.
- Hide it before Q2. Label live versions with the game clock.
- Box points don't match the header score: hold the last version and show the Updating badge.
- A recap snapshot with only a score: `Stats not captured for this quarter`.

**Check:** a unit test on this game gives the exact values above (±0.01), and they sum to 8. A second test runs varied box scores and asserts that both the exact and the shown parts sum to the margin.

### B3. Export (both visuals)

- **Sizes:** 1920×1080, 1080×1920, 1080×1080 and 1080×1350, plus a 1920×300 lower third with a transparent background for OBS.
- **Always on the image:** both teams (logos and colors), the score, the game state (`Q4 · 4:54`, `Through Q3` or `Final`), the date, `Source: ESPN · Courtside / WBB`, and the creator handle, which is editable and saved in `localStorage`. With no handle saved, the panel asks for one.
- **Headline:** the Momentum rules (D4) for the lead tracker. For the margin breakdown, its largest part, like `Shot-making and the offensive glass beat IUIN's edge at the free-throw line`. Editable before export.
- **Rendering:** draw from the same data at the exact pixel size, on an offscreen canvas or in an export component. Never screenshot the live layout. Load fonts first.
- **UI:** an Export button on each visual opens a small panel: size, headline, handle, Download PNG, Copy image. A hidden visual has no Export button.
- **Freshness:** stamp a live export with the clock it captured, and log `share_exported` with size, game state and clock.

[Waiting]
**Check:** the 16:9 and 9:16 images for event 401915894 match the content of the `Viz-*` boards. Team colors may differ from the boards (see C4). Every export has all the items listed under "Always on the image".

---

## Part C: New since Dec 19

### C1. Recap: rebuild the stats after a missed quarter break (P1)

**Seen (Dec 22, live):** in two games opened during Q4, the recap read "Through Q3" but had no turnovers, efficiency, team comparison or top performers. They filled in at Final.
**Do:** when `game.period` goes up and the last quarter has no snapshot:

1. Take the score through that quarter from the line scores. It is exact.
2. Rebuild team and player stats by counting every play up to the end of that quarter. Save them with `stats_source: rebuilt`.
3. Minutes can't be rebuilt from plays. Keep the current poll's minutes and label them like `Minutes as of Q4 6:22`.
4. Before saving, each team's rebuilt points must equal its line score through that quarter. If they don't, or plays are missing, save only the score with `stats_source: score_only` and show `Stats not captured for this quarter`.
5. The snapshot's chip shows a small `rebuilt` or `score only` mark. Snapshots taken on time use `stats_source: live`.
6. When a game is first opened late, do this for every finished quarter without a snapshot. The contract only covers the next period, so this step goes one further.

**Check:** open event 401915894's plays as if joining in Q4. The Q1, Q2 and Q3 snapshots all have team and player stats, and each team's points equal its line scores. Remove one scoring play and that snapshot becomes `score_only`.

### C2. Games with non-D1 opponents still show (P1)

**Seen (Dec 21):** they are on the slate.
**Do:** show a game only when both teams' ESPN team IDs are on the 2026-27 Division I list, `d1_teams_2026_27` (`espn_team_id`, `team_name`, `conference`). Check before anything else loads: the slate, the Booth games rail and direct links. ESPN's `groups=50` filter isn't enough, since it still returns D1 teams' games against non-D1 opponents. A missing or unknown ID means the game is hidden and logged. A direct link shows `Courtside covers D-I vs D-I games only.`
**Needs:** the list file, supplied beside this handoff as `data/d1_teams_2026_27.csv` (363 teams, copied from Krystal's `scorebook_app_live_bball` repo). Copy it into the repo. If it's missing, stop and ask Krystal for it. Don't build one from memory.
**Check:** a slate with one D1 vs D1 game and one D1 vs non-D1 game shows only the first. A missing team ID hides the game.

### C3. Usage map: the minimum isn't applied (P2)

**Seen (Dec 21):** in Sam Houston at Texas A&M (event 401923488), Ruke Ogbevire still shows at 108.7% TS on 2.8 true shot attempts and stretches the axis to 110%. The marks have no names.
**Do:** apply the usage map minimum (D5). Leave out players under it and count them in a note. Label the top 3 by game score, plus any player far off the guide lines. Keep the minimum in one config value.
**Check:** at Final, that player is left off and counted in the note. A player with 10 minutes and 3 true shot attempts stays; 9 minutes or 2.9 attempts doesn't.

### C4. Booth mode: colors and contrast (P2, build with A5)

**Seen (Dec 21):** Texas A&M's maroon turns mauve. The usage map stays white. "Watch tallies" is hard to read. Text in the date, event ID and play search boxes is nearly white on white. The selected view on the Players tab isn't highlighted. Score numbers are smaller than in the light layout.
**Do:**

1. **Team colors:** change what `resolveTeamColors(..., 'dark')` does. Today it mixes dark colors toward white, as the mockup's code does, and that shifts the hue. Use the brightening rule (D6), which keeps the hue. Don't copy the mockup's color function.
2. **Backgrounds and text:** use the `booth` colors in `tokens.json`. Page `#0F1E2B`, panels and the usage map's plot area `#16293A`, text `#E9EEF0`, muted text `#9FB3BD`, borders `#22394C`.
3. **Input boxes:** panel background with `#E9EEF0` text, and `color-scheme: dark` on the date box.
4. **Players tab:** fill the selected view with `#22394C` and white text, like the mockup's tab bar.
5. **Score size:** 36 px, as in the mockup, until Krystal decides (see Open choices).

**Check:** body text reaches 4.5:1 against its own background, "Watch tallies" and the input boxes included. Team color fills against `#0F1E2B` come out like this (allow ±1 per channel):

| Team | Feed color | Booth fill | Contrast |
| --- | --- | --- | --- |
| Texas A&M | `#500000` | `#E90000` | 3.6:1 |
| IU Indianapolis | `#A81F30` | `#D3273C` | 3.3:1 |
| South Dakota State | `#0033A0` | `#0756FF` | 3.05:1 |

---

## Part D: Shared rules

> **Note, added 2026-12-27:** where this handoff and `AGENTS.md` disagree, follow `AGENTS.md`. Two places do. In D1, a new score now shows at once, even when it doesn't equal the sum of its quarter cells; the Updating badge stays on until it does. In D6, don't use the `team_colors_sdv` lookup; go to the neutral color.

### D1. One source for the score [Waiting]

- The header score, the quarter cells and the clock always come from the same response, saved together with one `fetched_at`: the scoreboard when it answers, otherwise the summary's header.
- Never pair a scoreboard score with summary quarter cells.
- Before a new score shows, each team's score must equal the sum of its quarter cells, overtime included. If it doesn't, keep the last score that added up and show the Updating badge.
- If the two still disagree after 2 more polls, show the new score, fill the current quarter's cell as the score minus the finished quarters, and keep the badge until the feed catches up.

### D2. Late and missing data

- Poll every 30 seconds. Data is late when the last good fetch is more than 75 seconds old: hold the values and show the Updating badge. After 5 minutes, show `Feed delayed`.
- Missing is not zero. Show `–` for a missing stat, and 0 only when the feed sends 0.
- Rebuild play-based stats from the full plays list on every poll. ESPN edits and removes plays after sending them.

### D3. Formulas

| Name | Formula |
| --- | --- |
| Possessions | FGA − OREB + TO + 0.475·FTA. `team_poss` is one team's count; `poss` is the average of the two and feeds pace and ratings. |
| TS% and usage | Use 0.44·FTA, not 0.475. TS% = PTS / (2 × (FGA + 0.44·FTA)). |
| Elapsed seconds | (period − 1) × 600 + (600 − clock). Overtime: 2400 + 300 for each finished OT + (300 − clock). |
| Margin series [Waiting] | Home minus away after each scoring play. Starts at 0-0 and ends at the header score. |
| Run [Waiting] | One team scores 8 or more and the other scores nothing, from the first basket to the last. |
| Closest gap [Waiting] | The trailing team's smallest deficit after the leader's largest lead. None when the largest lead is the latest score. |
| Lead share [Waiting] | Share of elapsed clock with that team ahead. Tied time counts for neither. |
| Longest drought [Waiting] | Longest stretch with no points of any kind, from tip-off up to the current clock. |
| Current drought [Waiting] | Time since the team's last point of any kind, free throws included. Shown at 3:00 or more. |
| Biggest swing [Waiting] | The largest change in margin toward one team between two scores no more than 10 minutes of game clock apart, with the points each team scored in between. |
| Game score | PTS + 0.4·FGM − 0.7·FGA − 0.4·(FTA − FTM) + 0.7·OREB + 0.3·DREB + STL + 0.7·AST + 0.7·BLK − 0.4·PF − TO |
| Bench points [Waiting] | Sum of points for players who didn't start. ESPN's team box didn't send it for the test game. |

A zero denominator gives `–`, never 0% or an error.

### D4. Momentum headline [Waiting]

Use the first rule that fits:

1. The leader never trailed and led for 90% or more: `{Team} has led wire to wire; {Other} got within {closest gap}.` At Final: `led wire to wire`. With no closest gap, stop after "wire to wire".
2. The biggest swing is 10 or more: `{Team} erased a {n}-point deficit` when that team trailed by 10 or more at the start of the swing and has since tied or led. Otherwise `{Team} pulled away with a {a}–{b} run`, when that team leads.
3. `{Team} won the {period} {a}–{b} to lead by {n}`, for the last finished period, when the team that won it also leads.

If none fits, show no Momentum card.

> **Note, added 2026-12-30:** at Final, when the team that erased the deficit still lost, rule 2 leads with the result: `{Winner} won {a}–{b}; {Team} had erased a {n}-point deficit`.

### D5. Usage map minimum

A player needs a quarter of the game time played so far, overtime included, and 3 true shot attempts (FGA + 0.44·FTA). That is 2.5 minutes at the end of Q1, 5 at the half and 10 at the end of regulation.

### D6. Booth team colors

1. Start from the feed's primary color. Hex arrives without `#`, in either case.
2. Check it against `#0F1E2B`. Fills need 3:1 and text needs 4.5:1.
3. If it fails, raise its HSL lightness 5 points at a time until it passes, up to 85.
4. If it still fails, repeat with the feed's alternate color, then with the `team_colors_sdv` lookup if that file is in the repo, then use the neutral `#C9D5DB`. The alternate can be missing, white or black.
5. If the two teams' colors end up closer than 20 (CIE76), switch the away team to its alternate color.

---

## Open choices (Krystal's)

- **Build order:** the order above is a suggestion.
- **Ball security and Efficiency headlines:** no rules yet, so both cards stay hidden.
- **Booth score size:** 36 px in the mockup, half of Overview's 72 px. The Dec 17 review found it small for a booth.
- **Color check background:** the contract checks team colors against the page (`#0F1E2B`). Panels (`#16293A`) are slightly lighter, so a color that just passes on the page can fall short on a panel. `tokens.json` lists this as open.
- **`tokens.json`:** still a starter draft, not approved.

## Not verified

- B1's run, closest-gap and drought values against ESPN's raw plays. They match the mockup's chart.
- The app saving a quarter break while it's open, and any overtime game. Neither has been seen live.
- Which checkout holds the current code. As of Dec 19, the local `courtside-wbb` repo's last commit was from Nov 22, and the Design Studio Site was newer. Work in the checkout that produced the site.
- Whether `docs/mockups/` and `team_colors_sdv` are in that checkout.

## AGENTS.md

- It still has `[TBD]` placeholders for the stack, commands, folders and contract path. The commands in this file fill two of them.
- It asks for one screen or layer per branch and one PR each. Keep that, with one commit per task inside each branch.

## Also seen, not in this build order

- Recap: a quarter lost by the leader draws its game flow bar upward.
- Feed status: the table's values sit under the wrong headers.
- The slate shows tip times in Eastern time.

## What changed since Dec 19

| Where | Dec 19 | Now |
| --- | --- | --- |
| Build order | A1 first, A6 fifth | A6 first, and C1 to C4 added |
| A6 | Drop the header's quarter table, keep Quarter splits as it was | Quarter splits and the Points row also move to the header's feed. Raised to P1. |
| A2 | Open | Partly done; B1 finishes it |
| Possessions (B2) | 0.44·FTA | 0.475·FTA. Extra possessions is 1.73 (was 2.11) and Free throws is −1.90 (was −2.27). The shown bars are the same. |
| B2 rounding | Off by 1 at most | Can be off by 2, so adjust by the difference |
| Booth panels (A5) | The mockup's console | The console plus Foul watch, Scoring drought and Win probability |
| Droughts (A4) | Sample line at 1:30 | Any points, shown from 3:00 |
| Booth colors (A5) | `resolveTeamColors(..., 'dark')` as it was | Same function, new rule that keeps the hue (C4, D6) |
| Momentum (A8) | "Biggest swing" not defined | Defined, with a 10-minute limit |
| Decimals (A9) | One decimal for every other value | Two decimals for points per shot and free throw rate; percentages follow the whole-number rule |
| New | Not in the handoff | C1 missed quarter breaks, C2 non-D1 games, C3 usage map minimum, C4 Booth colors, D1 one source for the score |
