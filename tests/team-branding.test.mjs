import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as brandingApi from '../lib/team-branding.mjs';

const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/401918851.json', import.meta.url)));
const scoreLogo = 'https://a.espncdn.com/i/teamlogos/ncaa/500/2579.png';
const { brandingByTeam } = brandingApi;

test('joins ESPN branding by ID and prefers the default summary logo for light surfaces', () => {
  const summary = structuredClone(fixture);
  summary.header.competitions[0].competitors[0].team.logos.reverse();
  const branding = brandingByTeam({ competitors: [{ team: { id: 526, color: '00885a' } }, { team: { id: 2579 } }] }, summary);
  assert.equal(branding.get('2579').logo, scoreLogo);
  assert.equal(branding.get('2579').color, '#73000A');
  assert.equal(branding.get('526').logo, 'https://a.espncdn.com/i/teamlogos/ncaa/500/526.png');
  assert.equal(branding.get('526').color, '#00885A');
});

test('keeps a white primary and darkens its thin mark', () => {
  const branding = brandingByTeam({ competitors: [{ team: { id: 2579, logo: scoreLogo, color: 'ffffff', alternateColor: '73000a' } }] });
  const team = branding.get('2579');
  assert.equal(team.logo, scoreLogo);
  assert.equal(team.color, '#FFFFFF');
  assert.notEqual(team.mark, team.color);
});

test('uses summary box branding when needed and falls back for unsafe or missing values', () => {
  const comp = { competitors: [{ team: { id: 2579, logo: 'https://a.espncdn.com.example.test/logo.png', color: 'red' } }, { team: { id: 526, logo: 'http://a.espncdn.com/logo.png', color: '#fff' } }] };
  const branding = brandingByTeam(comp, { boxscore: { teams: [{ team: { id: '2579', logo: scoreLogo, color: '73000a' } }] } });
  assert.equal(branding.get('2579').logo, scoreLogo);
  assert.equal(branding.get('2579').color, '#73000A');
  assert.equal(branding.get('526').logo, null);
  assert.equal(branding.get('526').color, '#4F6D7A');
});

test('returns the exact displayed colors and feed inputs with a named matchup notice', () => {
  const competition = { competitors: [
    { homeAway: 'home', team: { id: '2', location: 'Columbia', color: '0b4f9c' } },
    { homeAway: 'away', team: { id: '1', location: 'Duke', color: '00539b', alternateColor: '909090' } },
  ] };
  let matchup = brandingApi.matchupBranding(competition);
  assert.deepEqual(matchup.resolution.inputs, { away: '00539B', awayAlt: '909090', home: '0B4F9C', homeAlt: null });
  assert.equal(matchup.resolution.surface, 'light');
  assert.equal(matchup.byTeam.get('1').color, matchup.resolution.away.color);
  assert.equal(matchup.resolution.swapped, 'away');
  assert.match(matchup.notice, /Duke shown in its secondary color/);
  delete competition.competitors[1].team.alternateColor;
  competition.competitors[0].team.alternateColor = '990000';
  matchup = brandingApi.matchupBranding(competition);
  assert.match(matchup.notice, /Columbia shown in its secondary color/);
  delete competition.competitors[0].team.alternateColor;
  assert.match(brandingApi.matchupBranding(competition).notice, /Duke shown in neutral gray/);
  assert.equal(brandingApi.matchupBranding(undefined).resolution, null);
});

test('a matchup with two fallback colors names both teams in the notice', () => {
  const {notice} = brandingApi.matchupBranding({competitors: [
    {homeAway:'away', team:{id:'1', location:'Duke'}},
    {homeAway:'home', team:{id:'2', location:'Columbia'}},
  ]});
  assert.match(notice, /Duke and Columbia use distinct neutral colors/);
});
