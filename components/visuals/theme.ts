import type { CSSProperties } from 'react';
import tokens from '../../design/tokens.json';

// visuals.css picks the light or Booth set.
const NAMES = {panel: 'surface', text: 'text', muted: 'text-muted', border: 'border', accent: 'accent', 'accent-text': 'accent-text', neutral: 'team-neutral'} as const;

const set = (theme: 'light' | 'booth') => Object.entries(NAMES)
  .map(([name, token]) => [`--cv-${theme}-${name}`, tokens.color[theme][token].value]);

export const visualColors = Object.fromEntries([...set('light'), ...set('booth'), ['--cv-white', tokens.color.light.surface.value],
  ...Object.entries(tokens.space).map(([key, value]) => [`--cv-space-${key}`, value]),
  ['--cv-type-small', tokens.type.style['numeric-small'].size]]) as CSSProperties;
