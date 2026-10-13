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

/** True only when every active requirement has a cached universe, so
 * selection seeding never runs on a stale or partial merge left over
 * from a previous requirement key. */
export function hasCachedUniverse(
  projectId: string | null | undefined,
  requirements: ScopeRequirement[],
  requirement: ScopeRequirement | null,
) {
  const active = resolvedRequirements(requirements, requirement);
  return active.length > 0 && active.every((item) => readScopeOracleUniverse(projectId, item) != null);
}
