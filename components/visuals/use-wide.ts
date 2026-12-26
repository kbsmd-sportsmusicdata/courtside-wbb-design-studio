import { useSyncExternalStore } from 'react';

/** Wider than a phone: room for a numbers table that starts open. */
const WIDE = '(min-width: 600px)';

export const isWide = (media: ((query: string) => {matches: boolean}) | undefined = globalThis.matchMedia) =>
  media ? media(WIDE).matches : true;

const subscribe = (changed: () => void) => {
  const list = globalThis.matchMedia?.(WIDE);
  list?.addEventListener('change', changed);
  return () => list?.removeEventListener('change', changed);
};

export const useWide = () => useSyncExternalStore(subscribe, () => isWide(), () => true);
