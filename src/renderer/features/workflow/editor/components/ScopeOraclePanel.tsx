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
import { buildInventoryUniverse } from './scopeInventoryUniverse';
import { uniqueRequirements } from './scopeRequirementHints';
import type { ScopeRequirement } from '../contracts/scopeV1';

interface Props { workflowId: string; nodeId: string; config: Record<string, unknown> }

export function ScopeOraclePanel({ workflowId, nodeId, config }: Props) {
  const activeProjectId = useProjectStore((state) => state.activeProject?.project_id);
  const state = useScopeOracleConfigState({ activeProjectId, config, nodeId, workflowId });
  const { handleRequirementsChange, requirements } = state;
  // Requirement changes go through the config-persisting handlers (not the raw
  // state setters): the backend run spec is built from node config, so hints,
  // restores, seeds, and clears must land there to reach execution.
  useScopeOracleEffects(workflowId, nodeId, state.requirement, state.requirements, state.handleRequirementChange, state.handleRequirementsChange, state.setUniverse, state.handleSelectionChange);
  const { handleRestore, isConnected, targetNodeLabel } = useScopeOracleTargetInfo(nodeId, state.handleRequirementChange as ((...args: never[]) => void) & { __restoreFromHint?: () => void });
  // Connected with zero requirements (agnostic downstream): whole-database
  // scope over the live project inventory. Never blocked for requirements.
  const projectWells = useProjectStore((s) => s.wells);
  const wholeDatabase = isConnected && !state.requirement && state.requirements.length === 0;
  const effectiveUniverse = useMemo(
    () => state.universe ?? (wholeDatabase ? buildInventoryUniverse(projectWells) : null),
    [state.universe, wholeDatabase, projectWells],
  );
  const { visibleCurveGroups, visibleDatasetGroups, visibleWells, readiness } = useScopeOracleSelectors(effectiveUniverse, state.selection, state.requirement, state.requirements, isConnected);
  const activeRequirementKey = useScopeOracleUniverseSync({ activeProjectId, requirement: state.requirement, requirements: state.requirements, setUniverse: state.setUniverse });
  const pendingOutputs = useMemo(() => buildScopeOracleOutputs(effectiveUniverse, state.selection, state.requirement, state.requirements, readiness, wholeDatabase), [readiness, wholeDatabase, state.requirement, state.requirements, state.selection, effectiveUniverse]);
  const { isPassing, onPass } = useScopeOracleOutputsSync({ activeProjectId, activeRequirementKey, handleSelectionChange: state.handleSelectionChange, nodeId, pendingOutputs, requirement: state.requirement, requirements: state.requirements, selection: state.selection, universe: effectiveUniverse, workflowId });
  const wellNamesMap = useMemo(() => Object.fromEntries(((effectiveUniverse)?.wells || []).map((item) => [item.well_id, item.well_name])), [effectiveUniverse]);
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
    universe={effectiveUniverse}
    visibleCurveGroups={visibleCurveGroups}
    visibleDatasetGroups={visibleDatasetGroups}
    visibleWells={visibleWells}
    wellNamesMap={wellNamesMap}
  />;
}
