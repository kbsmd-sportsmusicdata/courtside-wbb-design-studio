# Season data job

Makes one small JSON file per NCAA Division I women's basketball game: what both teams and their players had done before it. Season and last 5 numbers, D-I ranks and percentiles by position.

- **Job:** `.github/workflows/season-data.yml`. Three runs a day, for D-I games today and in the next two days (Eastern). GitHub can start a timed run hours late.
- **Files:** on the `season-stats` branch, never on `main`, so they don't touch the app, its builds or other branches. That branch holds only data and is always one commit. Don't merge it, or branch from it.
- **Address:** `https://raw.githubusercontent.com/kbsmd-sportsmusicdata/courtside-wbb-design-studio/season-stats/season/2027/{ESPN event ID}.json`. It works only while this repo is public. GitHub may serve a copy up to about 5 minutes old.
- **Frozen at tip-off:** a game that has started keeps its file, so a game always shows the season as it stood before.
- **Fill in past games:** Actions, Season data, Run workflow, with a from and to date.
- **New season:** change `2027` in the job file and the team list.

Run it yourself from the repo's top folder:

```
pip install pandas pyarrow
python season-data/build_season_context.py --season 2027 --teams data/d1_teams_2026_27.csv --out /tmp/season
```

Data: ESPN box scores and plays, via [SportsDataverse](https://github.com/sportsdataverse/sportsdataverse-data), used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The averages, ranks and percentiles are Courtside's own calculations.
