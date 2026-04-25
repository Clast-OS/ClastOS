// @vitest-environment jsdom
import { act, useState, type ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { ScopeInlineMultiSelect } from './ScopeInlineMultiSelect'
import { ScopeSearchPicker } from './ScopeSearchPicker'
import { useScopeOracleSelectors } from './useScopeOracleSelectors'
import type { OracleUniverse, ScopeRequirement, ScopeSelection } from '../contracts/scopeV1'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function MultiHarness() {
  const [selected, setSelected] = useState<string[]>([])
  return <ScopeInlineMultiSelect emptyLabel="All wells" options={['15/9-19', 'L05-06', 'L05-07']} selected={selected} onSetSelected={setSelected} />
}

function SingleHarness() {
  const [dataset, setDataset] = useState('')
  return <ScopeSearchPicker emptyLabel="Select zone dataset" options={['Formation Tops', 'Raw LAS']} value={dataset} onChange={setDataset} />
}

const oracleUniverse: OracleUniverse = {
  requirement: { axis: 'measurement', value: 'gamma_ray' },
  fetched_at: '2026-04-25T00:00:00.000Z',
  wells: [
    { well_id: 'w1', well_name: '15/9-19', field: 'STATOIL', operator: 'Q15', satisfies_requirement: true, matching_curve_count: 1 },
    { well_id: 'w2', well_name: 'L05-06', field: 'AMC', operator: 'FINDER_composites_22-02-2005', satisfies_requirement: true, matching_curve_count: 1 },
    { well_id: 'w3', well_name: 'L05-07', field: 'MOB', operator: 'FINDER_composites_22-02-2005', satisfies_requirement: true, matching_curve_count: 1 },
  ],
  dataset_groups: [
    { dataset_name: 'New', dataset_type: 'derived', well_count: 1, satisfies_requirement: true, instances: [{ dataset_id: 'd1', well_id: 'w1' }] },
    { dataset_name: 'Raw LAS', dataset_type: 'las', well_count: 2, satisfies_requirement: true, instances: [{ dataset_id: 'd2', well_id: 'w2' }, { dataset_id: 'd3', well_id: 'w3' }] },
  ],
  curve_groups: [
    { curve_name: 'GR', measurement: 'gamma_ray', instance_count: 2, well_count: 2, satisfies_requirement: true, instances: [
      { curve_id: 'c1', well_id: 'w1', dataset_id: 'd1', dataset_name: 'New', point_count: 10, depth_min_md: 1000, depth_max_md: 1100 },
      { curve_id: 'c2', well_id: 'w2', dataset_id: 'd2', dataset_name: 'Raw LAS', point_count: 10, depth_min_md: 1000, depth_max_md: 1100 },
    ] },
    { curve_name: 'GR_1', measurement: 'gamma_ray', instance_count: 1, well_count: 1, satisfies_requirement: true, instances: [
      { curve_id: 'c3', well_id: 'w3', dataset_id: 'd3', dataset_name: 'Raw LAS', point_count: 10, depth_min_md: 1000, depth_max_md: 1100 },
    ] },
  ],
  zones: [],
  stats: {
    total_wells: 3,
    matching_wells: 3,
    total_dataset_groups: 2,
    matching_dataset_groups: 2,
    total_curve_groups: 2,
    matching_curve_groups: 2,
    total_zones: 0,
    zones_with_overlap: 0,
  },
}

function OracleHarness(props: { selection: ScopeSelection; requirement: ScopeRequirement }) {
  const { visibleDatasetGroups, visibleWells } = useScopeOracleSelectors(oracleUniverse, props.selection, props.requirement)
  return <div data-datasets={JSON.stringify(visibleDatasetGroups.map((item) => item.id))} data-wells={JSON.stringify(visibleWells.map((item) => item.id))} />
}

const click = (node: Element | null | undefined) => act(() => { node?.dispatchEvent(new MouseEvent('click', { bubbles: true })) })

function mount(node: ReactElement) {
  const host = document.createElement('div')
  const root = createRoot(host)
  document.body.appendChild(host)
  act(() => root.render(node))
  return { host, root }
}

describe('Scope pickers', () => {
  it('updates multi-select summary as items are toggled', () => {
    const { host, root } = mount(<MultiHarness />)
    const trigger = () => host.querySelector('button')
    expect(trigger()?.textContent).toBe('All wells')
    click(trigger())
    click(Array.from(host.querySelectorAll('button')).find((item) => item.textContent === 'L05-06'))
    click(Array.from(host.querySelectorAll('button')).find((item) => item.textContent === 'L05-07'))
    expect(trigger()?.textContent).toBe('2 selected')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('applies a searchable single-select choice', () => {
    const { host, root } = mount(<SingleHarness />)
    const trigger = () => host.querySelector('button')
    expect(trigger()?.textContent).toBe('Select zone dataset')
    click(trigger())
    click(Array.from(host.querySelectorAll('button')).find((item) => item.textContent === 'Raw LAS'))
    expect(trigger()?.textContent).toBe('Raw LAS')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('narrows dataset and well matches to the selected curve context', () => {
    const selection: ScopeSelection = {
      well_ids: [],
      dataset_name_filter: [],
      curve_name_filter: ['GR_1'],
      interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] },
    }
    const requirement: ScopeRequirement = { axis: 'measurement', value: 'gamma_ray', source: 'vshale_hint' }
    const { host, root } = mount(<OracleHarness selection={selection} requirement={requirement} />)
    const node = host.querySelector('div')
    expect(node?.getAttribute('data-datasets')).toBe(JSON.stringify(['Raw LAS']))
    expect(node?.getAttribute('data-wells')).toBe(JSON.stringify(['w3']))
    act(() => root.unmount())
    document.body.innerHTML = ''
  })
})
