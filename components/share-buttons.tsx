"use client";
import { ExportButton } from './export-button';
import type { ExportRecord, ExportSpec } from './export-button';
import { exportDate, exportState } from '../lib/export-image.mjs';
import { marginHeadline } from '../lib/margin-parts.mjs';
import { momentum } from '../lib/momentum.mjs';

type Status = {state: string; period: number; clock: string; name?: string};
type Shared = {teams: ExportSpec['teams']; status: Status; through?: number; date: string; record: ExportRecord};

const common = ({teams, status, through, date}: Shared) => ({teams, state: exportState(status, {through}), date: exportDate(date)});

/** The lead tracker's headline follows the momentum rules; it stays empty when none fits. */
export function TrackerExport({series, ...shared}: Shared & {series: unknown}) {
  if (!series) return null;
  const headline = momentum(series, shared.teams, {final: shared.status.state === 'post' && !shared.through}) ?? '';
  return <ExportButton label="lead tracker" clock={shared.status.clock} record={shared.record}
    spec={{kind: 'tracker', ...common(shared), headline, series}}/>;
}

export function MarginExport({result, ...shared}: Shared & {result: Parameters<typeof marginHeadline>[0]}) {
  return <ExportButton label="margin breakdown" clock={shared.status.clock} record={shared.record}
    spec={{kind: 'margin', ...common(shared), headline: marginHeadline(result, {final: shared.status.state === 'post' && !shared.through, teams: shared.teams}), breakdown: result}}/>;
}
