import type { Curve, Dataset } from '../../features/project-browser/types'

const lower = (value: string | null | undefined) => value?.toLowerCase() ?? ''

export function hasPick(list: string[] | undefined, value: string | null | undefined) {
  return !list?.length || (typeof value === 'string' && list.includes(value))
}

export function hasText(value: string | null | undefined, query: string | undefined) {
  return !query || lower(value).includes(lower(query))
}

function curveMatches(curve: Curve, mnemonics: Set<string>, measures: Set<string>) {
  if (!mnemonics.size && !measures.size) return true
  const names = [curve.name, curve.standard_mnemonic].map(lower)
  const measurement = lower(curve.measurement)
  return names.some((value) => value && mnemonics.has(value)) || (measurement && measures.has(measurement))
}

export function matchesCurveFilters(
  dataset: Dataset,
  mnemonics: Set<string>,
  measures: Set<string>,
  requireAll: boolean,
) {
  if (!mnemonics.size && !measures.size) return dataset.curves.length > 0
  const matches = dataset.curves.filter((curve) => curveMatches(curve, mnemonics, measures))
  return requireAll ? matches.length >= mnemonics.size + measures.size : matches.length > 0
}
