import { useMemo, type ComponentProps } from 'react';
import { visualInput } from '../../lib/visuals/input.mjs';
import { visualData } from '../../lib/visuals/view.mjs';
import type { PlayerData } from './player';
import type { PointsByType } from './points-by-type';
import type { ShotDiet } from './shot-diet';
import type { StartersBench } from './starters-bench';
import type { UsageEfficiency } from './usage-efficiency';

export type VisualData = PlayerData & NonNullable<ComponentProps<typeof ShotDiet>['data']
  & ComponentProps<typeof StartersBench>['data'] & ComponentProps<typeof UsageEfficiency>['data']
  & NonNullable<ComponentProps<typeof PointsByType>['data']>>;
export type BoxModel = {status: {state: string}; plays?: unknown[]};

/** `summary` is the box summary the app is holding, and `model` is its adapted form, without ESPN's repeated plays. */
export function useVisualData(model: BoxModel | null, summary: unknown): VisualData | null {
  return useMemo(() => !model || !summary || model.status.state === 'pre' ? null
    : visualData(visualInput(model, summary), model.plays ?? []) as VisualData | null, [model, summary]);
}
