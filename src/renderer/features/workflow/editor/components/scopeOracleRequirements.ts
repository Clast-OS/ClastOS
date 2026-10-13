import type { ScopeRequirement } from '../contracts/scopeV1';

export function coerceRequirements(raw: unknown, fallback: ScopeRequirement | null) {
  if (!Array.isArray(raw)) return fallback ? [fallback] : [];
  return raw.filter((item): item is ScopeRequirement => Boolean(
    item && typeof item === 'object' && 'axis' in item && 'value' in item
  ));
}

export function resolvedRequirements(requirements: ScopeRequirement[], requirement: ScopeRequirement | null) {
  return requirements.length > 0 ? requirements : requirement ? [requirement] : [];
}

export function matchingRequirementIndex(curveName: string, measurement: string, requirements: ScopeRequirement[]) {
  // -1 when nothing matches: callers must not fall back to index 0, which
  // mistags unrelated curves (e.g. a gamma-ray curve as bulk_density) and
  // every downstream matcher trusts the tag first.
  return requirements.findIndex((item) => (
    (item.axis === 'measurement' && item.value.toLowerCase() === measurement.toLowerCase()) ||
    (item.axis === 'mnemonic' && item.value.toLowerCase() === curveName.toLowerCase())
  ));
}

export function matchingRequirement(curveName: string, measurement: string, requirements: ScopeRequirement[]) {
  const index = matchingRequirementIndex(curveName, measurement, requirements);
  return index >= 0 ? requirements[index] : undefined;
}

export function requirementKey(
  projectId: string | null | undefined,
  requirements: ScopeRequirement[],
  requirement: ScopeRequirement | null,
) {
  const active = resolvedRequirements(requirements, requirement);
  return projectId && active.length > 0
    ? `${projectId}:${active.map((item) => `${item.axis}:${item.value}`).join('|')}`
    : null;
}
