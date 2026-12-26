# AGENTS.md: Courtside

Courtside is a live companion app for NCAA Division I women's basketball games. It reads ESPN's public scoreboard and game summary feeds and has four screens: Overview, Players, Booth (producer mode) and Post-Game Recap.

This file is the one set of rules for every coding agent in this repo, Claude Code and Codex alike. CLAUDE.md only points here. If this file and another doc disagree, follow this file and flag the conflict in your PR.

Anything marked `[TBD]` hasn't been decided yet. Don't fill it in yourself; ask.

## Sources of truth

1. **This file:** rules and locked decisions.
2. **The data contract:** `[TBD: path in repo, e.g. docs/data-contract.md]`. It defines every field, formula, game state, fallback and snapshot rule. Change a field name, formula or threshold only by updating the contract in the same PR, and only after asking.
3. **The design folder:** `[TBD: path, e.g. /design]`. Design tokens, one mockup screenshot per screen and state, and notes.
4. **The prototype:** `[TBD: path or branch]`. Use it to see how data is fetched today. Don't copy its names or layout.

## Stack and commands

- Stack: `[TBD]`
- Install: `[TBD]`
- Run locally: `[TBD]`
- Test: `[TBD]`
- Lint and format: `[TBD]`

Don't add a framework, library or service that isn't listed here without asking first.

## Repo map

| Layer | Folder | Owns |
| --- | --- | --- |
| Adapter | `[TBD]` | The only code that knows ESPN paths. Turns raw JSON into `game`, `team`, `player` and `plays` records. |
| Derived | `[TBD]` | Every derived stat, run and snapshot, computed once. |
| Screens | `[TBD]` | Overview, Players, Booth, Recap. They read normalized and derived names only. |
| Tokens | `[TBD]` | Colors, type, spacing, `booth.bg`. |
| D-I list | `[TBD]` | `d1_teams_2026_27` (`espn_team_id`, `team_name`, `conference`). |
| Test fixtures | `[TBD]` | Recorded game files, such as the Dec 9 UConn at Notre Dame session export. |

## Locked product decisions

Don't change these. If one blocks you, stop and ask.

- **Overview is head-to-head.** Every row compares the two teams side by side, away on the left and home on the right.
- **Players opens on the player spotlight.** The side-by-side team box scores come after the player cards. It also has a combined sortable table and a usage × efficiency chart, both reading the same records.
- **Booth is a separate dark mode** on the `booth.bg` token (`#0F1E2B`, the navy from the Booth mockup). Team colors there go through the brightening rule in the contract: 3:1 contrast for fills, 4.5:1 for text.
- **Recap is built from quarter-end snapshots** ("Through Q2"), shown during the game and after Final.
- **Team colors and logos come from the live feed.** Never hard-code a school's color or logo. When the feed has none, use the neutral token or the team's initials.
- **Only Division I vs Division I games appear.** Any other game never loads.
- **Win probability shows only when ESPN sends it** for that game. Otherwise the component is hidden, with no placeholder.

## Data rules

- **Feed:** ESPN scoreboard (score, clock, status, line scores) and game summary (box scores, plays). Request ESPN directly from the browser first. Use the Sites server route only when the direct request fails, and go back to direct on the next poll.
- **Timing:** poll every 30 seconds. Data is late when the last good fetch is more than 75 seconds old: hold the values and show the Updating badge. After 5 minutes, show the "Feed delayed" banner.
- **Names:** screens never read ESPN paths or the prototype's names. The adapter renames at the boundary: `ppg`, `rpg`, `apg` → `pts`, `reb`, `ast`; `to` → `tov`; `tp` → `tpm` and `tpa`; text splits like `10-17` → made and attempted numbers; `poss_est` → `poss`; `tov_pct` → `tov_rate`; `orb_pct` → `oreb_pct`; `ft_rate` → `ftr`; `usage` → `usg_pct`, divided by 100.
- **Missing is not zero.** Keep a missing stat as `null` and show `–`. Show 0 only when the feed sends 0. Never draw a bar against a null.
- **Feed values to expect:** team colors come as hex with no `#`, in upper or lower case. The alternate color can be missing, white (`ffffff`) or black (`000000`). Attendance of 0 means not reported, so hide it. Unranked teams have no rank field at all. The TV list can be empty, even for a national game.
- **Score beats box score.** The scorebug always reads the competitor score. When box totals don't match it, box tables show the Updating badge.
- **Game state:** the adapter sets one `game.state` from the status state and name, and screens read only `game.state`. The adapter must keep `comp.status.type.name`, which the prototype drops.
- **Plays:** rebuild every play-based stat (runs, droughts, team fouls, lead changes) from the full plays list on every poll, never by adding new plays only. ESPN edits and removes plays after sending them.
- **Derived stats:** compute once, in the derived layer, with the contract's formulas. Possessions use 0.475 × FTA. TS% and usage use 0.44 × FTA. A zero denominator gives the empty mark, never 0% or an error. Pace and ratings wait until 2 minutes have been played.
- **Usage × efficiency chart:** a player appears once they've played a quarter of the game time played so far, overtime included, and taken 3 true shot attempts. That's 2.5 minutes at the end of Q1, 5 at the half and 10 at the end of regulation. Keep the rule in one config value.
- **Percentages** are stored as decimals (0.524) and formatted only on screen.
- **Fouls:** team fouls reset each quarter. A team is in the bonus at the opponent's 5th team foul of the quarter, and overtime carries over Q4's count. When plays are missing, hide the bonus chip; never guess.
- **D-I filter:** both teams' ESPN team IDs must be on `d1_teams_2026_27`, checked before anything else loads. A missing or unknown ID fails closed. ESPN's `groups=50` filter alone isn't enough, since it still returns D-I teams' games against non-D-I opponents.

## Recap snapshots

- Key each snapshot `{game_id}_{through}`, where `through` is Q1 to Q4, OT1, OT2 and so on, or FINAL. Save Q4 even when the game goes to overtime.
- Take one at each quarter break, at halftime and at Final. Refresh Final once, 30 minutes later.
- At Final and at that refresh, rewrite each snapshot's score and line scores from the final line scores. Leave its stats as captured, and show "Score corrected" when its score changed.
- Each snapshot has a `stats_source`: `live` when taken at the break, `rebuilt` when its stats were recounted from plays after a missed break or a recheck, `score_only` when they couldn't be.
- **Rechecking a saved quarter:** while the game is on, a saved quarter that turns out to be wrong (its players or team shooting don't add up to its score, or its line score has moved) may be recounted from plays, as for a missed quarter end. At any time, a saved quarter is replaced only by one with at least as much in it: team stats, and stats for every player. Otherwise keep its stats, correct only the score and show "Score corrected". A recount has no fast-break or off-turnover points, and its minutes are from the time of the recount.
- **Missed quarter end:** when `game.period` goes up with no snapshot, keep the exact score from the line scores and rebuild the box stats by counting every play up to the end of that quarter. Minutes can't be rebuilt, so they keep the late poll's value and read like "Minutes as of Q4 6:22". Before saving, each team's rebuilt points must match its line score. If they don't, or plays are missing, save the score and line scores only, as `score_only`, and show "Stats not captured for this quarter".

## Number display

- Whole numbers show no decimal place: 9, never 9.0.
- Percentages and ratings show one decimal place and drop a trailing .0: 52.4%, 50%.
- Shooting splits read made-attempted: 7-12.
- Format through one shared formatter, never inline in a component.

## Open decisions

None are open right now. If a rule here and the contract seem to disagree, ask before choosing.

## Design rules

- Use tokens only. No one-off colors, sizes or spacing in components.
- Build each screen to match its mockup screenshot in the design folder. Then compare your result with it and list any mismatch in the PR.
- Build every state the contract names for a component: loading, live, late, missing, final and excluded.

## How we work

- One screen or layer per branch, one PR each. Branch names: `[TBD]`.
- Never have two agents editing the same files at the same time. Current split: `[TBD]`.
- Before opening a PR, run tests and lint, check number formatting, and replay at least one recorded game from the test fixtures.
- In the PR, say which screen or layer changed, add screenshots of each state, list mismatches with the mockup, and list any contract change.
- Ask before you add a dependency, change a locked decision, or change a contract field, formula or threshold.
