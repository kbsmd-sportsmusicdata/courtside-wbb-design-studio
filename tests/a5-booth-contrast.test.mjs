import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const css = read('app/globals.css');
const booth = JSON.parse(read('design/tokens.json')).color.booth;
const luminance = hex => [1,3,5].map(i => parseInt(hex.slice(i,i+2),16)/255)
  .map(v => v <= .03928 ? v/12.92 : ((v+.055)/1.055)**2.4)
  .reduce((sum,v,i) => sum + v*[.2126,.7152,.0722][i], 0);
const ratio = (a,b) => { const [x,y] = [luminance(a),luminance(b)].sort((p,q) => q-p); return (x+.05)/(y+.05); };

test('small text that keeps a light-theme color or background reaches 4.5:1 in Booth', () => {
  const cases = [
    ['.booth .team-mark', '#FFFFFF'],
    ['.booth .source-stamp.warn span', booth.surface.value],
    ['.booth .correction', booth.surface.value],
  ];
  for (const [selector, background] of cases) {
    const rule = css.split('\n').find(line => line.startsWith(`${selector} {`));
    const token = rule?.match(/[{;]\s*color: var\(--booth-([a-z-]+)\)/)?.[1];
    assert.ok(token, `${selector} needs a Booth color token`);
    assert.ok(ratio(booth[token].value, background) >= 4.5, `${selector}: ${ratio(booth[token].value, background).toFixed(2)}:1`);
  }
});
