import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveTeamColors } from '../lib/team-colors.mjs';

const dukeColumbia = { away: '00539B', awayAlt: '909090', home: '6CACE4', homeAlt: '333333' };
const lookAlike = { ...dukeColumbia, home: '0B4F9C' };

test('Duke and Columbia retain their distinct light-surface primaries with legible ink', () => {
  const { away, home, swapped, gap } = resolveTeamColors(dukeColumbia);
  assert.equal(swapped, null);
  assert.ok(gap >= 20);
  assert.equal(away.color, '#00539B');
  assert.equal(away.ink, '#FFFFFF');
  assert.equal(home.color, '#6CACE4');
  assert.equal(home.ink, '#1B3A52');
  assert.equal(away.tint, 'rgb(219,231,241)');
});

test('Duke lifts to the first accessible HSL lightness step', () => {
  const result = resolveTeamColors(dukeColumbia, 'dark');
  assert.equal(result.swapped, null);
  assert.equal(result.away.color, '#006ECE');
  assert.equal(result.home.color, '#6CACE4');
});

test('look-alike primaries use away secondary, then home secondary, then neutral away', () => {
  for (const [overrides, swapped, color] of [
    [{}, 'away', '#909090'],
    [{ awayAlt: 'FFFFFF' }, 'home', '#333333'],
    [{ awayAlt: '', homeAlt: 'bad' }, 'neutral', '#4F6D7A'],
    [{ awayAlt: '0C529A', homeAlt: '004F9C' }, 'neutral', '#4F6D7A'],
  ]) {
    const result = resolveTeamColors({ ...lookAlike, ...overrides });
    assert.equal(result.swapped, swapped);
    assert.equal(result[swapped === 'home' ? 'home' : 'away'].color, color);
    assert.ok(result.gap < 20);
  }
  assert.equal(resolveTeamColors({ away: '00539B', home: '0B4F9C' }, 'dark').away.color, '#C9D5DB');
});

test('absent or invalid primaries fall back to a valid alternate, then the surface neutral', () => {
  for (const primary of [undefined, '', 'red', '#123', 'gggggg', 0]) {
    assert.equal(resolveTeamColors({ away: primary, awayAlt: '#FeDb01', home: '000000' }).away.color, '#FEDB01');
    assert.equal(resolveTeamColors({ away: primary, awayAlt: 'broken', home: '000000' }).away.color, '#4F6D7A');
    assert.equal(resolveTeamColors({ away: primary, home: '000000' }, 'dark').away.color, '#C9D5DB');
  }
});

function luminance(hex) {
  const [r,g,b] = hex.slice(1).match(/../g).map(byte => {
    const x = Number.parseInt(byte, 16) / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}

function contrast(left, right) {
  const [low, high] = [luminance(left), luminance(right)].sort((a,b) => a-b);
  return (high + 0.05) / (low + 0.05);
}

test('every resolved ink meets 4.5:1 and each mark meets 3:1 on its intended surface', () => {
  for (const [surface, background] of [['light', '#FFFFFF'], ['dark', '#16293A']]) {
    for (let red = 0; red <= 255; red += 51) for (let green = 0; green <= 255; green += 51) for (let blue = 0; blue <= 255; blue += 51) {
      const input = [red,green,blue].map(x => x.toString(16).padStart(2,'0')).join('');
      const result = resolveTeamColors({ away: input, home: 'FFFF00' }, surface);
      for (const {color, ink, mark} of [result.away, result.home]) {
        assert.ok(contrast(color, ink) >= 4.5, `${color} fill, ${ink} ink`);
        assert.ok(contrast(background, mark) >= 3, `${background} surface, ${mark} mark`);
      }
    }
  }
  assert.equal(resolveTeamColors({ away: '808080', home: '0000FF' }).away.ink, '#000000');
});

test('two fallback neutrals distinguish the teams and meet contrast requirements on both surfaces', () => {
  for (const [surface, background, awayNeutral, homeNeutral] of [
    ['light', '#FFFFFF', '#4F6D7A', '#886B54'],
    ['dark', '#16293A', '#C9D5DB', '#6B7584'],
  ]) {
    for (const inputs of [{}, {away:'invalid', homeAlt:'invalid'}, {away:awayNeutral}]) {
      const {away, home, swapped, gap} = resolveTeamColors(inputs, surface);
      assert.equal(away.color, awayNeutral);
      assert.equal(home.color, homeNeutral);
      assert.equal(swapped, 'neutral');
      assert.equal(gap, 0);
      assert.notEqual(away.mark, home.mark);
      for (const team of [away, home]) {
        assert.ok(contrast(team.color, team.ink) >= 4.5);
        assert.ok(contrast(background, team.mark) >= 3);
      }
    }
    assert.equal(resolveTeamColors({away:'FF0000'}, surface).home.color, awayNeutral);
    assert.equal(resolveTeamColors({homeAlt:'FF0000'}, surface).home.color, '#FF0000');
  }
});

test('D6 hue-preserving Booth colors match the three handoff samples', () => {
  for (const [primary, expected] of [['500000','#E90000'],['A81F30','#D3273C'],['0033A0','#0756FF']]) {
    const {away} = resolveTeamColors({away:primary,home:'FFFF00'},'dark');
    const channels = value => value.slice(1).match(/../g).map(byte=>parseInt(byte,16));
    assert.ok(channels(away.color).every((value,i)=>Math.abs(value-channels(expected)[i])<=1), primary+' became '+away.color);
    assert.ok(contrast('#0F1E2B',away.color)>=3);
    assert.ok(contrast(away.color,away.ink)>=4.5);
  }
});
