#!/usr/bin/env python3
"""Build Courtside's season context: one small JSON file per Division I game.

  pip install pandas pyarrow
  python season-data/build_season_context.py --season 2027 --teams data/d1_teams_2026_27.csv --out season

Season 2027 means 2026-27. With no other options it writes a file for each D-I game dated today or
in the next 2 days (Eastern), and never touches a game that has started. Each file holds what both
teams and their players had done BEFORE that game's date, so tonight is never inside its own season
numbers and an old game never shows a later season line.

  --event 401912839      just these games (repeatable), started or not
  --from / --to DATE     every D-I game in a date range, started or not (for filling in past games)
  --today DATE           pretend it is this date (for tests)
  --cache DIR            keep the downloads here

Source: SportsDataverse's public ESPN women's college basketball data (CC BY 4.0). D-I vs D-I only.
Rates use the app's own formulas and key names (lib/visuals/game-visuals.mjs, lib/statpack.mjs).
"""
import argparse, json, math, os, sys, tempfile, time, urllib.request
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo
import numpy as np, pandas as pd

SCHEMA = 1
BASE = 'https://github.com/sportsdataverse/sportsdataverse-data/releases/download/espn_womens_college_basketball_'
MIN_GAMES, MIN_MINUTES, MIN_PEERS, LAST = 5, 100, 30, 5
RIM = ['LayUpShot', 'DunkShot', 'TipShot']
POS = {'G': 'G', 'PG': 'G', 'SG': 'G', 'F': 'F', 'SF': 'F', 'PF': 'F', 'C': 'C'}

# key: (numerator, denominator, scale, smallest denominator, lower is better)
TEAM = {
    'ppp': ('pts', 'poss', 1, 0, False), 'opp_ppp': ('opp_pts', 'poss', 1, 0, True),
    'efg_pct': ('efgm', 'fga', 1, 0, False), 'ts_pct': ('pts', 'tsa2', 1, 0, False), 'tp_pct': ('tpm', 'tpa', 1, 0, False),
    'tov_pct': ('to', 'tov_den', 1, 0, True), 'orb_pct': ('oreb', 'oreb_den', 1, 0, False), 'ft_rate': ('fta', 'fga', 1, 0, False),
    # Per game, for Head to head's count rows.
    **{k: (k, 'games', 1, 0, k == 'to') for k in ('reb', 'oreb', 'ast', 'to', 'stl', 'blk')},
    'bench_points': ('bench_pts', 'bench_games', 1, 0, False),
}
PLAYER = {
    **{k + '_pg': (k, 'games', 1, 0, k == 'tov') for k in ('min', 'pts', 'reb', 'ast', 'tov')},
    'game_score': ('gmsc', 'games', 1, 0, False),
    'pts_40': ('pts', 'min', 40, 0, False), 'reb_40': ('reb', 'min', 40, 0, False), 'ast_40': ('ast', 'min', 40, 0, False),
    'stl_blk_40': ('stocks', 'min', 40, 0, False), 'tov_40': ('tov', 'min', 40, 0, True),
    'bad_pass_tov_40': ('badpass', 'pmin', 40, 0, True), 'rim_makes_40': ('rim_m', 'pmin', 40, 0, False),
    'corner3_makes_40': ('c3_m', 'pmin', 40, 0, False),
    'ts_pct': ('pts', 'tsa2', 1, 50, False), 'usg_pct': ('used', 'used_den', 1, 0, False),
    'ast_pct': ('ast', 'ast_den', 1, 0, False), 'tov_pct': ('tov', 'tov_den', 1, 25, True),
    'rim_pct': ('rim_m', 'rim_a', 1, 15, False), 'dreb_pct': ('dreb', 'dreb_den', 1, 0, False),
}
PERCENTILES = ['ts_pct', 'ast_pct', 'tov_pct', 'rim_pct', 'dreb_pct',  # pick 6e
               'pts_40', 'reb_40', 'ast_40', 'stl_blk_40', 'tov_40', 'bad_pass_tov_40', 'rim_makes_40', 'corner3_makes_40', 'usg_pct', 'game_score']  # the radars
SCALE = ['pts_40', 'ts_pct', 'ast_40', 'usg_pct', 'stl_blk_40']  # the five axes that also place tonight
ZERO_IS_ZERO = set(PERCENTILES) - {'usg_pct', 'game_score'}  # D7 rule 4
PLAYER_LAST = ['min_pg', 'pts_pg', 'reb_pg', 'ast_pg', 'ts_pct', 'usg_pct']
LAST_LEAST = {'ts_pct': 2 * 10}  # 10 true shot attempts over the last 5

def load(kind, file, season, cache, columns=None):
    path = os.path.join(cache, f'{file}_{season}.parquet')
    if not os.path.exists(path):
        for wait in (10, 30, 60, None):  # a download can fail for a moment
            try:
                urllib.request.urlretrieve(f'{BASE}{kind}/{file}_{season}.parquet', path + '.part')
                break
            except OSError:
                if wait is None:
                    raise
                time.sleep(wait)
        os.replace(path + '.part', path)
    return pd.read_parquet(path, columns=columns)

def numeric(df, cols):
    df = df.copy()
    for c in cols:
        df[c] = pd.to_numeric(df[c], errors='coerce').astype(float)
    return df

def team_games(season, d1, cache, bench):
    """One row per team per D-I game, with every input the team stats need."""
    c = {'team_score': 'pts', 'field_goals_made': 'fgm', 'field_goals_attempted': 'fga', 'three_point_field_goals_made': 'tpm', 'three_point_field_goals_attempted': 'tpa',
         'free_throws_attempted': 'fta', 'offensive_rebounds': 'oreb', 'defensive_rebounds': 'dreb', 'total_rebounds': 'reb', 'total_turnovers': 'to', 'assists': 'ast', 'steals': 'stl', 'blocks': 'blk'}
    t = numeric(load('team_boxscores', 'team_box', season, cache), [*c, 'game_id', 'team_id', 'opponent_team_id']).rename(columns=c)
    t = t[t.team_id.isin(d1) & t.opponent_team_id.isin(d1) & (t.fga > 0)].drop_duplicates(['game_id', 'team_id'])
    t['one'] = t.fga - t.oreb + t.to + .475 * t.fta
    opp = t[['game_id', 'team_id', 'pts', 'dreb', 'oreb', 'one']].rename(columns={'team_id': 'opponent_team_id', 'pts': 'opp_pts', 'dreb': 'opp_dreb', 'oreb': 'opp_oreb', 'one': 'opp_one'})
    t = t.merge(opp, on=['game_id', 'opponent_team_id']).merge(bench, how='left', on=['game_id', 'team_id'])
    t['day'] = pd.to_datetime(t.game_date.astype(str)).dt.date
    t['games'] = 1.0
    t['bench_games'] = t.bench_pts.notna().astype(float)
    t['poss'] = (t.one + t.opp_one) / 2
    t['efgm'] = t.fgm + .5 * t.tpm
    t['tsa2'] = 2 * (t.fga + .44 * t.fta)
    t['tov_den'] = t.fga + .475 * t.fta + t.to
    t['oreb_den'] = t.oreb + t.opp_dreb
    return t.sort_values(['game_date_time', 'game_id'])

def player_box(season, d1, cache):
    c = {'minutes': 'min', 'points': 'pts', 'field_goals_made': 'fgm', 'field_goals_attempted': 'fga', 'free_throws_made': 'ftm', 'free_throws_attempted': 'fta', 'offensive_rebounds': 'oreb',
         'defensive_rebounds': 'dreb', 'rebounds': 'reb', 'assists': 'ast', 'steals': 'stl', 'blocks': 'blk', 'turnovers': 'tov', 'fouls': 'pf'}
    p = numeric(load('player_boxscores', 'player_box', season, cache), [*c, 'game_id', 'team_id', 'opponent_team_id', 'athlete_id', 'team_score']).rename(columns=c)
    return p[p.team_id.isin(d1) & p.opponent_team_id.isin(d1) & (p['min'] > 0)].drop_duplicates(['game_id', 'athlete_id'])

def bench_points(p):
    """Blank when a game doesn't list five starters or the players don't add up to the score, as in the app."""
    g = p.assign(st=p.starter.astype(bool), b=p.pts.where(~p.starter.astype(bool), 0)).groupby(['game_id', 'team_id']).agg(st=('st', 'sum'), b=('b', 'sum'), pts=('pts', 'sum'), score=('team_score', 'first'))
    return g.b.where((g.st == 5) & (g.pts == g.score)).rename('bench_pts').reset_index()

def player_games(season, p, t, cache):
    """One row per player per D-I game. Play-counted stats are blank in a game with no plays."""
    tc = ['fgm', 'fga', 'fta', 'to', 'dreb', 'opp_oreb', 'day']
    mins = p.groupby(['game_id', 'team_id'])['min'].sum().rename('tmin').reset_index()
    p = p.merge(t[['game_id', 'team_id', *tc]].rename(columns={k: 't_' + k for k in tc}), on=['game_id', 'team_id']).merge(mins, on=['game_id', 'team_id'])
    b = load('pbp', 'play_by_play', season, cache, ['game_id', 'type_text', 'text', 'scoring_play', 'points_attempted', 'coordinate_x_raw', 'coordinate_y_raw', 'athlete_id_1'])
    b = b[b.game_id.isin(p.game_id)]
    made, rim, kind = b.scoring_play.fillna(False).astype(bool), b.type_text.isin(RIM), b.type_text.fillna('')
    c3 = b.points_attempted.eq(3) & b.coordinate_y_raw.le(5) & (b.coordinate_x_raw - 25).abs().ge(20)
    bad = kind.str.contains('turnover', case=False) & b.text.fillna('').str.contains('bad pass', case=False)
    n = pd.DataFrame({'game_id': b.game_id.astype(float), 'athlete_id': pd.to_numeric(b.athlete_id_1, errors='coerce').astype(float),
                      'rim_a': rim, 'rim_m': rim & made, 'c3_m': c3 & made, 'badpass': bad}).groupby(['game_id', 'athlete_id']).sum().astype(float).reset_index()
    p = p.merge(n, how='left', on=['game_id', 'athlete_id'])
    plays = p.game_id.isin(set(b.game_id.astype(float)))
    for c in ('rim_a', 'rim_m', 'c3_m', 'badpass'):
        p[c] = p[c].fillna(0).where(plays, 0)
    share = p['min'] / (p.tmin / 5)
    tsa = p.fga + .44 * p.fta
    return p.assign(
        day=p.t_day, games=1.0, pmin=p['min'].where(plays, 0), stocks=p.stl + p.blk, tsa2=2 * tsa, used=tsa + p.tov,
        tov_den=p.fga + .475 * p.fta + p.tov, used_den=share * (p.t_fga + .44 * p.t_fta + p.t_to),
        ast_den=share * p.t_fgm - p.fgm, dreb_den=share * (p.t_dreb + p.t_opp_oreb),
        gmsc=p.pts + .4 * p.fgm - .7 * p.fga - .4 * (p.fta - p.ftm) + .7 * p.oreb + .3 * p.dreb + p.stl + .7 * p.ast + .7 * p.blk - .4 * p.pf - p.tov,
    ).sort_values(['game_date_time', 'game_id'])

def rates(games, by, spec, least=None):
    """Sum the inputs, then divide, so a 30-shot game counts more than a 3-shot one."""
    need = sorted({x for n, d, *_ in spec.values() for x in (n, d)})
    s = games.groupby(by)[need].sum()
    out = pd.DataFrame(index=s.index)
    for k, (n, d, scale, low, _) in spec.items():
        low = (least or {}).get(k, 0 if least is not None else low)
        out[k] = (scale * s[n] / s[d]).where((s[d] > 0) & (s[d] >= low))
    return out.round(9), s  # so equal rates tie, whatever order they were added in

def percentile(v):
    """100 x (peers below + half of those tied, the player included) / peers, as in D7."""
    return 50 * ((v.rank(method='min') - 1) + v.rank(method='max')) / len(v)

def half_up(x):
    return math.floor(x + .5)

def clean(row, keys):
    return {k: round(float(row[k]), 6) for k in keys if pd.notna(row[k])}

def as_of(day, teams, players):
    """Everything known before `day`: team values, ranks and last 5; player values, percentiles and last 5."""
    t, p = teams[teams.day < day], players[players.day < day]
    if t.empty:
        return None
    season, _ = rates(t, 'team_id', TEAM)
    ranks = pd.DataFrame({k: season[k].rank(method='min', ascending=TEAM[k][4]) for k in TEAM})
    last, _ = rates(t.groupby('team_id').tail(LAST), 'team_id', TEAM)
    last_ranks = pd.DataFrame({k: last[k].rank(method='min', ascending=TEAM[k][4]) for k in TEAM})
    games, through = t.groupby('team_id').size(), t.groupby('team_id').day.max()
    ps, sums = rates(p, 'athlete_id', PLAYER)
    who = p.groupby('athlete_id')[['athlete_display_name', 'team_id', 'athlete_position_abbreviation']].last()
    pos = who.athlete_position_abbreviation.map(POS)
    ok = (sums.games >= MIN_GAMES) & (sums['min'] >= MIN_MINUTES) & pos.notna()
    pct, peers = pd.DataFrame(index=ps.index, columns=PERCENTILES, dtype=float), {}
    scale = {}
    for q in 'GFC':
        peers[q], scale[q] = {}, {}
        for k in PERCENTILES:
            v = ps.loc[ok & (pos == q), k].dropna()
            if len(v) < MIN_PEERS:
                continue
            r = percentile(v)
            r = 100 - r if PLAYER[k][4] else r
            pct.loc[v.index, k] = r.where(v != 0, 100 if PLAYER[k][4] else 0) if k in ZERO_IS_ZERO else r
            peers[q][k] = len(v)
            if k in SCALE:
                scale[q][k] = [round(float(x), 4) for x in np.percentile(v, range(101))]
    plast, _ = rates(p.groupby('athlete_id').tail(LAST), 'athlete_id', {k: PLAYER[k] for k in PLAYER_LAST}, LAST_LEAST)
    return dict(season=season, ranks=ranks, last=last, last_ranks=last_ranks, games=games, through=through, teams=len(season),
                ps=ps, sums=sums, who=who, pos=pos, ok=ok, pct=pct, peers=peers, scale=scale, plast=plast, pthrough=p.groupby('athlete_id').day.max())

def team_block(c, team):
    if team not in c['season'].index:
        return None
    out = {'games': int(c['games'][team]), 'through': str(c['through'][team]), 'season': clean(c['season'].loc[team], TEAM),
           'rank': {k: int(v) for k, v in c['ranks'].loc[team].items() if pd.notna(v)}}
    if c['games'][team] >= LAST:
        out['last5'] = clean(c['last'].loc[team], TEAM)
        out['last5_rank'] = {k: int(v) for k, v in c['last_ranks'].loc[team].items() if pd.notna(v)}
    return out

def player_blocks(c, team):
    out = {}
    for i in c['who'].index[c['who'].team_id == team]:
        n = int(c['sums'].games[i])
        row = {'name': c['who'].athlete_display_name[i], 'pos': c['pos'][i] if pd.notna(c['pos'][i]) else None, 'games': n,
               'minutes': half_up(c['sums']['min'][i]), 'season': clean(c['ps'].loc[i], PLAYER)}
        if n >= LAST:
            row['last5'] = clean(c['plast'].loc[i], PLAYER_LAST)
        if c['ok'][i]:
            row['percentile'] = {k: half_up(c['pct'].at[i, k]) for k in PERCENTILES if pd.notna(c['pct'].at[i, k])}
        out[str(int(i))] = row
    return out

def schedule(season, d1, cache):
    s = load('schedules', 'wbb_schedule', season, cache, ['game_id', 'home_id', 'away_id', 'game_date', 'date', 'status_type_state'])
    s = s[s.home_id.isin(d1) & s.away_id.isin(d1)].drop_duplicates('game_id')
    return s.assign(day=pd.to_datetime(s.game_date.astype(str)).dt.date)

def same(path, data):
    if not os.path.exists(path):
        return False
    with open(path) as h:
        old = json.load(h)
    return {**old, 'built_at': None} == {**json.loads(json.dumps(data)), 'built_at': None}

def main():
    a = argparse.ArgumentParser()
    a.add_argument('--season', type=int, default=2027); a.add_argument('--teams', required=True); a.add_argument('--out', default='season')
    a.add_argument('--event', action='append', type=int); a.add_argument('--from', dest='start', type=date.fromisoformat); a.add_argument('--to', type=date.fromisoformat)
    a.add_argument('--today', type=date.fromisoformat); a.add_argument('--days', type=int, default=3); a.add_argument('--cache'); a = a.parse_args()
    cache = a.cache or tempfile.mkdtemp()
    os.makedirs(cache, exist_ok=True)
    d1 = set(pd.read_csv(a.teams).espn_team_id.astype(int))
    box = player_box(a.season, d1, cache)
    teams = team_games(a.season, d1, cache, bench_points(box))
    players = player_games(a.season, box, teams, cache)
    games = schedule(a.season, d1, cache)
    now = datetime.now(timezone.utc)
    if a.event:
        todo = games[games.game_id.isin(a.event)]
    elif a.start:
        todo = games[(games.day >= a.start) & (games.day <= (a.to or a.start))]
    else:
        today = a.today or now.astimezone(ZoneInfo('America/New_York')).date()
        todo = games[(games.day >= today) & (games.day < today + timedelta(days=a.days)) & (games.status_type_state == 'pre')]
        if not a.today:  # a game that has tipped off keeps the file it had
            todo = todo[pd.to_datetime(todo.date, utc=True) > now]
    folder = os.path.join(a.out, str(a.season))
    os.makedirs(folder, exist_ok=True)
    written = kept = 0
    for day, group in todo.groupby('day'):
        c = as_of(day, teams, players)
        if c is None:
            continue
        for g in group.itertuples():
            blocks = {str(int(x)): team_block(c, x) for x in (g.away_id, g.home_id)}
            people = {**player_blocks(c, g.away_id), **player_blocks(c, g.home_id)}
            used = [q for q in 'GFC' if any(x['pos'] == q for x in people.values())]
            data = {'schema': SCHEMA, 'event_id': str(g.game_id), 'season': f'{a.season - 1}-{a.season % 100:02d}', 'before': str(day), 'built_at': now.strftime('%Y-%m-%dT%H:%M:%SZ'),
                    'source': 'ESPN via SportsDataverse, CC BY 4.0. D-I games only.', 'd1_teams': c['teams'],
                    'eligible': {'games': MIN_GAMES, 'minutes': MIN_MINUTES}, 'peers': {q: c['peers'][q] for q in used}, 'scale': {q: c['scale'][q] for q in used},
                    'teams': {k: v for k, v in blocks.items() if v},
                    'players': people}
            path = os.path.join(folder, f'{g.game_id}.json')
            if same(path, data):  # nothing new, so leave the file and its time alone
                kept += 1
                continue
            with open(path + '.part', 'w') as h:
                json.dump(data, h, separators=(',', ':'), allow_nan=False)
            os.replace(path + '.part', path)
            written += 1
    print(f'{written} files written and {kept} unchanged in {folder}; data through {teams.day.max()}; {teams.game_id.nunique()} D-I games, {len(players.game_id.unique()) - int((players.groupby("game_id").pmin.sum() > 0).sum())} without plays')
    if teams.empty or (a.event and written + kept < len(a.event)):
        sys.exit('Some games could not be built.')

if __name__ == '__main__':
    main()
