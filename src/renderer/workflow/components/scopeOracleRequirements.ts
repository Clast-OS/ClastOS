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
  const index = requirements.findIndex((item) => (
    (item.axis === 'measurement' && item.value.toLowerCase() === measurement.toLowerCase()) ||
    (item.axis === 'mnemonic' && item.value.toLowerCase() === curveName.toLowerCase())
  ));
  return index >= 0 ? index : 0;
}

export function matchingRequirement(curveName: string, measurement: string, requirements: ScopeRequirement[]) {
  return requirements[matchingRequirementIndex(curveName, measurement, requirements)];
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
