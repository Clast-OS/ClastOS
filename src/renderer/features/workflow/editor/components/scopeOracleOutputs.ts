import type { OracleUniverse, ScopeReadiness, ScopeRequirement, ScopeSelection, ScopeV1Contract } from '../contracts/scopeV1';
import { resolveScopeRows } from './scopeOracleResolvedRows';

export type ScopeOracleOutputs = {
  wells: Array<{ well_id: string; well_name: string }>;
  scope: Omit<ScopeV1Contract, 'emitted_at'>;
};

export function buildScopeOracleOutputs(
  universe: OracleUniverse | null,
  selection: ScopeSelection,
  requirement: ScopeRequirement | null,
  requirements: ScopeRequirement[],
  readiness: ScopeReadiness
): ScopeOracleOutputs | null {
  if (!universe || !requirement) return null;
  const activeRequirements = requirements.length > 0 ? requirements : [requirement];
  const resolved = resolveScopeRows(universe, selection, activeRequirements);
  const wells = Array.from(new Map(resolved.map((row) => [
    row.well_id, { well_id: row.well_id, well_name: row.well_name },
  ])).values());
  const zoneSummary = selection.interval.mode === 'zones' ? `${selection.interval.zone_ids.length} zones` : 'full interval';
  return {
    wells,
    scope: {
      contract_version: activeRequirements.length > 1 ? '1.1' : '1.0',
      node: 'scope', requirement, requirements: activeRequirements, selection, resolved, readiness,
      summary: `${selection.well_ids.length} wells · ${selection.curve_name_filter.length} curve name${selection.curve_name_filter.length !== 1 ? 's' : ''} · ${zoneSummary}`,
    },
  };
}
