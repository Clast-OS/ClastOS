import { useCallback, useEffect, useMemo } from 'react';
import { fetchBackend } from '../../../../lib/fetchBackend';
import type { OracleUniverse, ScopeRequirement } from '../contracts/scopeV1';
import { readCachedUniverse } from './scopeOracleCache';
import { requirementKey, resolvedRequirements } from './scopeOracleRequirements';
import { mergeUniverses } from './scopeUniverseMerge';
import { writeScopeOracleUniverse } from './useScopeOracleEffects';

interface Params {
  activeProjectId: string | null | undefined;
  requirement: ScopeRequirement | null;
  requirements: ScopeRequirement[];
  setUniverse: (value: OracleUniverse | null) => void;
}

export function useScopeOracleUniverseSync({ activeProjectId, requirement, requirements, setUniverse }: Params) {
  const activeRequirementKey = useMemo(() => requirementKey(activeProjectId, requirements, requirement), [activeProjectId, requirement, requirements]);
  useEffect(() => { setUniverse(readCachedUniverse(activeProjectId, requirements, requirement)); }, [activeProjectId, activeRequirementKey, requirement, requirements, setUniverse]);
  const refreshUniverse = useCallback(async () => {
    const active = resolvedRequirements(requirements, requirement);
    if (!activeProjectId || active.length === 0) return;
    try {
      const universes = await Promise.all(active.map(async (item) => {
        const response = await fetchBackend('/workflow/scope/oracle', { method: 'POST', body: JSON.stringify({ project_id: activeProjectId, requirement: { axis: item.axis, value: item.value } }) });
        const universe = (await response.json()) as OracleUniverse;
        writeScopeOracleUniverse(activeProjectId, item, universe);
        return universe;
      }));
      setUniverse(mergeUniverses(universes));
    } catch (error) {
      console.error('Failed to refresh oracle universe:', error);
      setUniverse(null);
    }
  }, [activeProjectId, requirement, requirements, setUniverse]);
  useEffect(() => {
    const handleRefresh = () => { void refreshUniverse(); };
    window.addEventListener('clastos:project-browser-refreshed', handleRefresh);
    window.addEventListener('clastos:well-loaded', handleRefresh);
    return () => {
      window.removeEventListener('clastos:project-browser-refreshed', handleRefresh);
      window.removeEventListener('clastos:well-loaded', handleRefresh);
    };
  }, [refreshUniverse]);
  return activeRequirementKey;
}
