// @vitest-environment jsdom
import { act, type ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { useScopeOracleSelectors } from './useScopeOracleSelectors'
import type { OracleUniverse, ScopeRequirement, ScopeSelection } from '../contracts/scopeV1'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const requirement: ScopeRequirement = { axis: 'measurement', value: 'gamma_ray', source: 'ml_hint' }

const selection: ScopeSelection = {
  well_ids: [],
  dataset_name_filter: [],
  curve_name_filter: [],
  interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] },
}

const universe: OracleUniverse = {
  requirement,
  fetched_at: '2026-09-28T00:00:00.000Z',
  wells: [
    { well_id: 'w1', well_name: 'A-1', field: 'F', operator: 'O', satisfies_requirement: true, matching_curve_count: 1 },
    { well_id: 'w2', well_name: 'B-1', field: 'F', operator: 'O', satisfies_requirement: false, matching_curve_count: 0 },
  ],
  dataset_groups: [
    { dataset_name: 'FINAL', dataset_type: 'log', well_count: 2, satisfies_requirement: true, instances: [{ dataset_id: 'd1', well_id: 'w1' }, { dataset_id: 'd2', well_id: 'w2' }] },
  ],
  curve_groups: [
    { curve_name: 'GR', measurement: 'gamma_ray', instance_count: 1, well_count: 1, satisfies_requirement: true, instances: [
      { curve_id: 'c1', well_id: 'w1', dataset_id: 'd1', dataset_name: 'FINAL', point_count: 10, depth_min_md: 1000, depth_max_md: 1100 },
    ] },
    { curve_name: 'RHOB', measurement: 'bulk_density', instance_count: 1, well_count: 1, satisfies_requirement: false, instances: [
      { curve_id: 'c2', well_id: 'w2', dataset_id: 'd2', dataset_name: 'FINAL', point_count: 10, depth_min_md: 1000, depth_max_md: 1100 },
    ] },
  ],
  zones: [],
  stats: {
    total_wells: 2,
    matching_wells: 1,
    total_dataset_groups: 1,
    matching_dataset_groups: 1,
    total_curve_groups: 2,
    matching_curve_groups: 1,
    total_zones: 0,
    zones_with_overlap: 0,
  },
}

function Harness(props: { selection: ScopeSelection }) {
  const { visibleCurveGroups, visibleDatasetGroups, visibleWells } = useScopeOracleSelectors(universe, props.selection, requirement)
  return (
    <div
      data-curves={JSON.stringify(visibleCurveGroups.map((item) => `${item.id}:${item.satisfies}`))}
      data-datasets={JSON.stringify(visibleDatasetGroups.map((item) => `${item.id}:${item.satisfies}`))}
      data-wells={JSON.stringify(visibleWells.map((item) => `${item.id}:${item.satisfies}`))}
    />
  )
}

function mount(node: ReactElement) {
  const host = document.createElement('div')
  const root = createRoot(host)
  document.body.appendChild(host)
  act(() => root.render(node))
  return host
}

describe('useScopeOracleSelectors variable inventory', () => {
  it('lists non-matching variables of the filtered wells instead of hiding them', () => {
    const host = mount(<Harness selection={selection} />)
    const div = host.querySelector('div')
    expect(JSON.parse(div?.getAttribute('data-curves') ?? '[]')).toEqual(['GR:true', 'RHOB:false'])
    expect(JSON.parse(div?.getAttribute('data-wells') ?? '[]')).toEqual(['w1:true', 'w2:false'])
    expect(JSON.parse(div?.getAttribute('data-datasets') ?? '[]')).toEqual(['FINAL:true'])
  })

  it('still cross-filters variables by selected wells', () => {
    const host = mount(<Harness selection={{ ...selection, well_ids: ['w1'] }} />)
    const div = host.querySelector('div')
    expect(JSON.parse(div?.getAttribute('data-curves') ?? '[]')).toEqual(['GR:true'])
    expect(JSON.parse(div?.getAttribute('data-wells') ?? '[]')).toEqual(['w1:true', 'w2:false'])
  })
})

function ReadinessHarness(props: {
  selection: ScopeSelection
  requirement: ScopeRequirement | null
  requirements?: ScopeRequirement[]
  isConnected?: boolean
}) {
  const { readiness } = useScopeOracleSelectors(
    universe,
    props.selection,
    props.requirement,
    props.requirements ?? [],
    props.isConnected ?? false,
  )
  return <div data-status={readiness.status} data-blockers={JSON.stringify(readiness.blockers)} />
}

function readinessOf(host: Element) {
  const div = host.querySelector('div')
  return {
    status: div?.getAttribute('data-status'),
    blockers: JSON.parse(div?.getAttribute('data-blockers') ?? '[]') as string[],
  }
}

describe('useScopeOracleSelectors whole-database readiness', () => {
  const selected: ScopeSelection = {
    ...selection,
    well_ids: ['w1'],
    dataset_name_filter: ['FINAL'],
    curve_name_filter: ['GR'],
  }

  it('stays blocked with NO_REQUIREMENTS_SET when disconnected and empty', () => {
    const host = mount(
      <ReadinessHarness selection={selected} requirement={null} requirements={[]} isConnected={false} />,
    )
    const readiness = readinessOf(host)
    expect(readiness.status).toBe('blocked')
    expect(readiness.blockers).toContain('NO_REQUIREMENTS_SET')
  })

  it('does not block on requirements when connected with zero requirements', () => {
    const host = mount(
      <ReadinessHarness selection={selected} requirement={null} requirements={[]} isConnected />,
    )
    const readiness = readinessOf(host)
    expect(readiness.blockers).not.toContain('NO_REQUIREMENTS_SET')
    expect(readiness.status).toBe('ready')
  })

  it('still requires a selection in whole-database mode', () => {
    const host = mount(
      <ReadinessHarness selection={selection} requirement={null} requirements={[]} isConnected />,
    )
    const readiness = readinessOf(host)
    expect(readiness.status).toBe('blocked')
    expect(readiness.blockers).toContain('NO_WELLS_SELECTED')
  })
})
