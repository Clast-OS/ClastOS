import { describe, expect, it } from 'vitest'
import { getDefaultNodeConfig, getNodeByType } from '.'

describe('phit node registration', () => {
  it('exposes PHIT from Density-Neutron as a Computation node', () => {
    const node = getNodeByType('phit')
    expect(node?.type).toBe('phit')
    expect(node?.displayName).toBe('PHIT from Density-Neutron')
    expect(node?.category).toBe('Computation')
    expect(node?.inputs.map((input) => input.id)).toEqual(['scope'])
    expect(node?.outputs.map((output) => output.id)).toEqual(['result', 'matrix_density', 'summary'])
    expect(node?.scopeHints?.requiredMeasurements).toEqual(['bulk_density', 'neutron_porosity'])
  })

  it('defaults to filtrate 1.0 g/cc and standard output names', () => {
    const config = getDefaultNodeConfig('phit')
    expect(config.rhoMf).toBe(1.0)
    expect(config.densityFeature).toBe('bulk_density')
    expect(config.neutronFeature).toBe('neutron_porosity')
    expect(config.curveName).toBe('PHIT_DN')
    expect(config.matrixCurveName).toBe('RHOMA_DN')
  })
})
