import { useMemo, type ComponentProps } from 'react';
import type { TeamBranding } from '../team-branding';
import { visualInput } from '../../lib/visuals/input.mjs';
import { visualData } from '../../lib/visuals/view.mjs';
import { CompareRadar, type CompareChoice } from './compare-radar';
import { ShotDiet } from './shot-diet';
import { visualColors } from './theme';

type Data = NonNullable<ComponentProps<typeof ShotDiet>['data'] & ComponentProps<typeof CompareRadar>['data']>;

/**
 * Overview's visuals. `summary` is the box summary the app is holding, and `model` is its adapted form.
 * `choice` is where the reader left the comparison.
 */
export function OverviewVisuals({model, summary, branding, updating, choice, onChoice}: {
  model: {status: {state: string}; plays?: unknown[]} | null; summary: unknown; branding: TeamBranding; updating?: boolean;
  choice?: CompareChoice; onChoice?: (choice: CompareChoice) => void;
}) {
  const data = useMemo(() => !model || model.status.state === 'pre' ? null
    : visualData(visualInput(model, summary), model.plays ?? []) as Data | null, [model, summary]);
  if (!data) return null;
  return <div className="cv-pair cv-screen" style={visualColors}>
    <ShotDiet data={data} branding={branding} updating={updating}/>
    {data.players.length > 0 && <CompareRadar data={data} branding={branding} updating={updating}
      view={choice?.view ?? 'overall'} players={choice?.players} onChange={onChoice}/>}
  </div>;
}
