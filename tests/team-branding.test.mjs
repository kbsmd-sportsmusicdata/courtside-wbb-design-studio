import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { brandingByTeam, NEUTRAL_TEAM_ACCENT } from '../lib/team-branding.mjs';

const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/401918851.json', import.meta.url)));
const scoreLogo = 'https://a.espncdn.com/i/teamlogos/ncaa/500/2579.png';

test('joins ESPN branding by ID and prefers the default summary logo for light surfaces', () => {
  const summary = structuredClone(fixture);
  summary.header.competitions[0].competitors[0].team.logos.reverse();
  const branding = brandingByTeam({ competitors: [{ team: { id: 526, color: '00885a' } }, { team: { id: 2579 } }] }, summary);
  assert.deepEqual(branding.get('2579'), { logo: scoreLogo, accent: '#73000a' });
  assert.deepEqual(branding.get('526'), { logo: 'https://a.espncdn.com/i/teamlogos/ncaa/500/526.png', accent: '#00885a' });
});

test('uses the scoreboard image and a readable alternate color when primary is too light', () => {
  const branding = brandingByTeam({ competitors: [{ team: { id: 2579, logo: scoreLogo, color: 'ffffff', alternateColor: '73000a' } }] });
  assert.deepEqual(branding.get('2579'), { logo: scoreLogo, accent: '#73000a' });
});

test('uses summary box branding when needed and falls back for unsafe or missing values', () => {
  const comp = { competitors: [{ team: { id: 2579, logo: 'https://a.espncdn.com.example.test/logo.png', color: 'red' } }, { team: { id: 526, logo: 'http://a.espncdn.com/logo.png', color: '#fff' } }] };
  const branding = brandingByTeam(comp, { boxscore: { teams: [{ team: { id: '2579', logo: scoreLogo, color: '73000a' } }] } });
  assert.deepEqual(branding.get('2579'), { logo: scoreLogo, accent: '#73000a' });
  assert.deepEqual(branding.get('526'), { logo: null, accent: NEUTRAL_TEAM_ACCENT });
});
