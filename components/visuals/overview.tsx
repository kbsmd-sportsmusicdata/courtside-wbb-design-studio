import { useMemo, type ComponentProps } from 'react';
import type { TeamBranding } from '../team-branding';
import { visualInput } from '../../lib/visuals/input.mjs';
import { visualData } from '../../lib/visuals/view.mjs';
import { CompareRadar } from './compare-radar';
import { ShotDiet } from './shot-diet';

type Data = NonNullable<ComponentProps<typeof ShotDiet>['data'] & ComponentProps<typeof CompareRadar>['data']>;

/** Overview's visuals. `summary` is the box summary the app is holding, and `model` is its adapted form. */
export function OverviewVisuals({model, summary, branding, updating}: {
  model: {status: {state: string}} | null; summary: {plays?: unknown[]} | null | undefined; branding: TeamBranding; updating?: boolean;
}) {
  const data = useMemo(() => !model || model.status.state === 'pre' ? null
    : visualData(visualInput(model, summary), summary?.plays ?? []) as Data | null, [model, summary]);
  if (!data) return null;
  return <div className="cv-pair cv-screen">
    <ShotDiet data={data} branding={branding} updating={updating}/>
    <CompareRadar data={data} branding={branding} updating={updating} view="overall"/>
  </div>;
}
