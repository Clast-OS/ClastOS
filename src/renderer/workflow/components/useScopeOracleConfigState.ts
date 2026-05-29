import { useCallback, useEffect, useRef, useState } from 'react';
import { useWorkflowStore } from '../../stores/workflowStore';
import type { OracleUniverse, ScopeRequirement, ScopeSelection } from '../contracts/scopeV1';
import { readCachedUniverse } from './scopeOracleCache';
import { coerceRequirements } from './scopeOracleRequirements';
import { coerceSelection, sameSelection } from './scopeOracleSelection';

interface Params {
  activeProjectId: string | null | undefined;
  config: Record<string, unknown>;
  nodeId: string;
  workflowId: string;
}

function reconcileSelection(universe: OracleUniverse | null, next: ScopeSelection) {
  if (!universe || !next.interval.zonation_dataset_id) return next;
  const zonation = universe.zones.find((item) => item.zonation_dataset_id === next.interval.zonation_dataset_id);
  if (!zonation || next.well_ids.includes(zonation.well_id)) return next;
  return { ...next, interval: { ...next.interval, zonation_dataset_id: null, zone_ids: [] } };
}

export function useScopeOracleConfigState({ activeProjectId, config, nodeId, workflowId }: Params) {
  const updateNodeConfig = useWorkflowStore((state) => state.updateNodeConfig);
  const initialRequirement = config.requirement as ScopeRequirement | null || null;
  const initialRequirements = coerceRequirements(config.requirements, initialRequirement);
  const [requirement, setRequirement] = useState<ScopeRequirement | null>(initialRequirements[0] ?? null);
  const [requirements, setRequirements] = useState<ScopeRequirement[]>(initialRequirements);
  const [universe, setUniverse] = useState<OracleUniverse | null>(() => readCachedUniverse(activeProjectId, initialRequirements, initialRequirement));
  const [selection, setSelection] = useState<ScopeSelection>(coerceSelection(config.selection));
  const selectionRef = useRef(selection);
  useEffect(() => { selectionRef.current = selection; }, [selection]);
  const handleSelectionChange = useCallback((next: ScopeSelection) => {
    const reconciled = reconcileSelection(universe, next);
    if (sameSelection(selectionRef.current, reconciled)) return;
    selectionRef.current = reconciled;
    setSelection(reconciled);
    updateNodeConfig(workflowId, nodeId, { ...config, selection: reconciled });
  }, [config, nodeId, universe, updateNodeConfig, workflowId]);
  const handleRequirementChange = useCallback((next: ScopeRequirement | null) => {
    const nextRequirements = next ? [next] : [];
    setRequirement(next);
    setRequirements(nextRequirements);
    updateNodeConfig(workflowId, nodeId, { ...config, requirement: next, requirements: nextRequirements });
  }, [config, nodeId, updateNodeConfig, workflowId]);
  const handleRequirementsChange = useCallback((next: ScopeRequirement[]) => {
    setRequirements(next);
    setRequirement(next[0] ?? null);
    updateNodeConfig(workflowId, nodeId, { ...config, requirement: next[0] ?? null, requirements: next });
  }, [config, nodeId, updateNodeConfig, workflowId]);
  return { handleRequirementChange, handleRequirementsChange, handleSelectionChange, requirement, requirements, selection, setUniverse, universe };
}
