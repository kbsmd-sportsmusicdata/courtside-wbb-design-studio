import type { CSSProperties } from 'react';
import tokens from '../../design/tokens.json';

// visuals.css picks the light or Booth set.
const NAMES = {panel: 'surface', text: 'text', muted: 'text-muted', border: 'border', accent: 'accent', 'accent-text': 'accent-text', neutral: 'team-neutral'} as const;

const set = (theme: 'light' | 'booth') => Object.entries(NAMES)
  .map(([name, token]) => [`--cv-${theme}-${name}`, tokens.color[theme][token].value]);

export const visualColors = Object.fromEntries([...set('light'), ...set('booth'), ['--cv-white', tokens.color.light.surface.value],
  ...Object.entries(tokens.space).map(([key, value]) => [`--cv-space-${key}`, value]),
  ['--cv-pick-width', tokens.layout['recap-picker-width']],
  ['--cv-radar-max', tokens.layout['radar-max-width']], ['--cv-radar-paired-max', tokens.layout['radar-paired-max-width']],
  ['--cv-type-section', tokens.type.style['recap-section'].size], ['--cv-type-card', tokens.type.style['section-title'].size],
  ['--cv-type-stat', tokens.type.style['stat-value'].size], ['--cv-radius', tokens.radius.lg], ['--cv-shadow', tokens.shadow.card],
  ['--cv-type-small', tokens.type.style['numeric-small'].size], ['--cv-type-table', tokens.type.style.table.size], ['--cv-radius-bar', tokens.radius.bar]]) as CSSProperties;
