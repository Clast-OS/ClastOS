import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWorkflowStore } from '../../store';
import type { OracleUniverse, ScopeSelection } from '../contracts/scopeV1';
import type { ScopeOracleOutputs } from './scopeOracleOutputs';
import { seedSelection, sameSelection } from './scopeOracleSelection';

interface Params {
  activeRequirementKey: string | null;
  handleSelectionChange: (value: ScopeSelection) => void;
  nodeId: string;
  pendingOutputs: ScopeOracleOutputs | null;
  selection: ScopeSelection;
  universe: OracleUniverse | null;
  workflowId: string;
}

export function useScopeOracleOutputsSync({ activeRequirementKey, handleSelectionChange, nodeId, pendingOutputs, selection, universe, workflowId }: Params) {
  const updateNodeOutputs = useWorkflowStore((state) => state.updateNodeOutputs);
  const [isPassing, setIsPassing] = useState(false);
  const pendingSignature = useMemo(() => JSON.stringify(pendingOutputs), [pendingOutputs]);
  const lastSignature = useRef<string | null>(null);
  const pendingSeedKey = useRef<string | null>(null);
  const selectionSeeded = useRef(false);
  const previousRequirementKey = useRef<string | null>(activeRequirementKey);
  const emitOutputs = useCallback((outputs: ScopeOracleOutputs | null) => {
    updateNodeOutputs(workflowId, nodeId, outputs ? { wells: outputs.wells, scope: { ...outputs.scope, emitted_at: new Date().toISOString() } } : {});
  }, [nodeId, updateNodeOutputs, workflowId]);
  useEffect(() => {
    if (previousRequirementKey.current !== activeRequirementKey) {
      previousRequirementKey.current = activeRequirementKey;
      pendingSeedKey.current = activeRequirementKey;
    }
  }, [activeRequirementKey]);
  useEffect(() => {
    if (!universe) return;
    const seeded = seedSelection(universe);
    const hasSelection = selection.well_ids.length > 0 || selection.curve_name_filter.length > 0 || selection.dataset_name_filter.length > 0;
    // Any live selection means the user (or a saved workflow) owns it.
    if (hasSelection) selectionSeeded.current = true;
    // Explicit requirement changes reseed. Otherwise seed once: an empty
    // selection afterwards is the user unselecting, which must stick (the
    // null requirement key of whole-database mode must not reseed forever).
    const requirementChanged = pendingSeedKey.current !== null && pendingSeedKey.current === activeRequirementKey;
    if ((!hasSelection && !selectionSeeded.current) || requirementChanged) {
      pendingSeedKey.current = null;
      if (!sameSelection(selection, seeded)) {
        selectionSeeded.current = true;
        handleSelectionChange(seeded);
      }
    }
  }, [activeRequirementKey, handleSelectionChange, selection, universe]);
  useEffect(() => {
    if (pendingSignature === lastSignature.current) return;
    lastSignature.current = pendingSignature;
    emitOutputs(pendingOutputs);
  }, [emitOutputs, pendingOutputs, pendingSignature]);
  const onPass = useCallback(async () => {
    setIsPassing(true);
    try {
      lastSignature.current = pendingSignature;
      emitOutputs(pendingOutputs);
    } finally { setIsPassing(false); }
  }, [emitOutputs, pendingOutputs, pendingSignature]);
  return { isPassing, onPass };
}
