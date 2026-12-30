import type { TeamBranding } from '../team-branding';
import { useVisualData, type BoxModel } from './use-visual-data';
import { ShotDiet } from './shot-diet';
import { visualColors } from './theme';

type Props = {model: BoxModel | null; summary: unknown; branding: TeamBranding; updating?: boolean};

// `summary` is the box summary the app is holding, and `model` is its adapted form.

/** Directly under Head to head. */
export function OverviewShotDiet({model, summary, branding, updating}: Props) {
  const data = useVisualData(model, summary);
  if (!data) return null;
  return <div className="cv-screen" style={visualColors}><ShotDiet data={data} branding={branding} updating={updating}/></div>;
}
