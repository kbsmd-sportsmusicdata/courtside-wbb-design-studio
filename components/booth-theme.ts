import type { CSSProperties } from 'react';
import tokens from '../design/tokens.json';

export const boothVariables = {
  ...Object.fromEntries(Object.entries(tokens.color.booth).map(([key, token]) => [`--booth-${key}`, token.value])),
  ...Object.fromEntries(Object.entries(tokens.space).map(([key, value]) => [`--booth-space-${key}`, value])),
  ...Object.fromEntries(Object.entries(tokens.radius).map(([key, value]) => [`--booth-radius-${key}`, value])),
  ...Object.fromEntries(Object.entries(tokens.type.style).map(([key, token]) => [`--booth-type-${key}`, token.size])),
  '--booth-selected-ink': tokens.color.light.surface.value,
  '--booth-score-size': tokens.type.style['score-booth'].size,
  '--booth-rail-width': tokens.layout['booth-rail-width'],
  '--booth-comparison-slot-height': tokens.layout['booth-comparison-slot-height'],
  '--booth-spotlight-slot-height': tokens.layout['booth-spotlight-slot-height'],
  '--booth-mobile-play-feed-max-height': tokens.layout['booth-mobile-play-feed-max-height'],
  '--booth-divider-width': tokens.layout['divider-width'],
} as CSSProperties;

// Media queries cannot read scoped CSS custom properties.
export const boothResponsiveCss = `
html:has(.booth-console-shell), body:has(.booth-console-shell) {
  background: ${tokens.color.booth.page.value};
}
@media (width >= ${tokens.layout['booth-rail-breakpoint']}) {
  /* The three columns take the whole first screen; the full-width slot follows below and scrolls into view. */
  .booth-console-shell .booth-columns { grid-template-rows: minmax(100%, max-content) max-content; overflow-y: auto; }
  /* The play feed scrolls inside its column, so it must not set the row's height. */
  .booth-console-shell .booth-play-column { contain: size; }
}
@media (width < ${tokens.layout['booth-rail-breakpoint']}) {
  .studio.booth-console-shell { display: block; height: auto; min-height: 100dvh; }
  .booth-console-shell .booth-main { display: flex; flex-direction: column; }
  .booth-rail { display: none; }
  .booth-mobile-games { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); gap: var(--booth-space-2); }
  .booth-mobile-games :is(input, select) { width: 100%; min-width: 0; }
  .booth-columns { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .booth-play-column { grid-column: 1/-1; }
  .booth-play-feed ol { max-height: var(--booth-mobile-play-feed-max-height); }
}
@media (width <= ${tokens.layout['booth-stack-breakpoint']}) {
  .booth-columns { grid-template-columns: 1fr; }
  .booth-score-strip { grid-template-columns: 1fr; }
  .booth-score-team { padding-inline: var(--booth-space-1); }
}
`;
