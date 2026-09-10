import type { OracleUniverse, ScopeRequirement } from '../contracts/scopeV1';
import { mergeUniverses } from './scopeUniverseMerge';
import { resolvedRequirements } from './scopeOracleRequirements';
import { readScopeOracleUniverse } from './useScopeOracleEffects';

export function readCachedUniverse(
  projectId: string | null | undefined,
  requirements: ScopeRequirement[],
  requirement: ScopeRequirement | null,
) {
  return mergeUniverses(
    resolvedRequirements(requirements, requirement)
      .map((item) => readScopeOracleUniverse(projectId, item))
      .filter(Boolean) as OracleUniverse[]
  );
}
