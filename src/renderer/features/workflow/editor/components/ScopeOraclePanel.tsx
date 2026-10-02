import { useCallback, useMemo } from 'react';
import { useProjectStore } from '../../../../shared/stores/projectStore';
import { useScopeOracleSelectors } from './useScopeOracleSelectors';
import { ScopeOraclePanelView } from './ScopeOraclePanelView';
import { buildScopeOracleOutputs } from './scopeOracleOutputs';
import { useScopeOracleConfigState } from './useScopeOracleConfigState';
import { useScopeOracleOutputsSync } from './useScopeOracleOutputsSync';
import { useScopeOracleTargetInfo } from './useScopeOracleTargetInfo';
import { useScopeOracleUniverseSync } from './useScopeOracleUniverseSync';
import { useScopeOracleEffects } from './useScopeOracleEffects';
import { uniqueRequirements } from './scopeRequirementHints';
import type { ScopeRequirement } from '../contracts/scopeV1';

interface Props { workflowId: string; nodeId: string; config: Record<string, unknown> }

export function ScopeOraclePanel({ workflowId, nodeId, config }: Props) {
  const activeProjectId = useProjectStore((state) => state.activeProject?.project_id);
  const state = useScopeOracleConfigState({ activeProjectId, config, nodeId, workflowId });
  const { handleRequirementsChange, requirements } = state;
  useScopeOracleEffects(workflowId, nodeId, state.requirement, state.requirements, state.handleRequirementChange, state.handleRequirementsChange, state.setUniverse, state.handleSelectionChange);
  const { visibleCurveGroups, visibleDatasetGroups, visibleWells, readiness } = useScopeOracleSelectors(state.universe, state.selection, state.requirement);
  const activeRequirementKey = useScopeOracleUniverseSync({ activeProjectId, requirement: state.requirement, requirements: state.requirements, setUniverse: state.setUniverse });
  const pendingOutputs = useMemo(() => buildScopeOracleOutputs(state.universe, state.selection, state.requirement, state.requirements, readiness), [readiness, state.requirement, state.requirements, state.selection, state.universe]);
  const { isPassing, onPass } = useScopeOracleOutputsSync({ activeRequirementKey, handleSelectionChange: state.handleSelectionChange, nodeId, pendingOutputs, selection: state.selection, universe: state.universe, workflowId });
  const { handleRestore, isConnected, targetNodeLabel } = useScopeOracleTargetInfo(nodeId, state.handleRequirementChange as ((...args: never[]) => void) & { __restoreFromHint?: () => void });
  const wellNamesMap = useMemo(() => Object.fromEntries((state.universe?.wells || []).map((item) => [item.well_id, item.well_name])), [state.universe]);
  const handleAddRequirement = useCallback((item: ScopeRequirement) => {
    // Manual Scope requirements (manual_override) are how agnostic downstream
    // nodes (QC Audit, ML) get their inputs: Scope defines them, nodes consume.
    handleRequirementsChange(uniqueRequirements([...requirements, { ...item, source: 'manual_override' as const }]));
  }, [handleRequirementsChange, requirements]);
  const handleRemoveRequirement = useCallback((index: number) => {
    handleRequirementsChange(requirements.filter((_, position) => position !== index));
  }, [handleRequirementsChange, requirements]);
  return <ScopeOraclePanelView
    handleRestore={handleRestore}
    handleRequirementChange={state.handleRequirementChange}
    handleAddRequirement={handleAddRequirement}
    handleRemoveRequirement={handleRemoveRequirement}
    handleSelectionChange={state.handleSelectionChange}
    isConnected={isConnected}
    isPassing={isPassing}
    matchingCurveNames={visibleCurveGroups.filter((item) => item.satisfies).map((item) => item.id)}
    matchingDatasetNames={visibleDatasetGroups.filter((item) => item.satisfies).map((item) => item.id)}
    matchingWellIds={visibleWells.filter((item) => item.satisfies).map((item) => item.id)}
    onPass={onPass}
    readiness={readiness}
    requirement={state.requirement}
    requirements={state.requirements}
    selection={state.selection}
    targetNodeLabel={targetNodeLabel}
    universe={state.universe}
    visibleCurveGroups={visibleCurveGroups}
    visibleDatasetGroups={visibleDatasetGroups}
    visibleWells={visibleWells}
    wellNamesMap={wellNamesMap}
  />;
}
