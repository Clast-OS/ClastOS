// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { VshalePreviewRows } from './VshalePreviewRows'
import { resolveVshaleRows } from './resolveVshaleRows'
import { mergeRowOverride, type VshaleConfig, type VshaleRowOverride } from './vshaleConfig'
import type { Workflow } from '../types'
import type { ScopeRequirement, ScopeSelection } from '../contracts/scopeV1'
import type { Well } from '../../features/project-browser/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function Harness() {
  const [config, setConfig] = useState<VshaleConfig>({ method: 'linear', gr_min_source: 'default_10', gr_max_source: 'default_150', gr_min_manual: null, gr_max_manual: null, zone_clipping: 'endpoints_only', endpoint_overrides: {} })
  const rows = [
    { key: 'row_1', wellId: 'well_1', wellName: '15/9-19', zoneName: 'zone_1', topMd: 1000, baseMd: 1100, grCurveId: 'curve_1', grCurveName: 'GR' },
    { key: 'row_2', wellId: 'well_1', wellName: '15/9-19', zoneName: 'zone_2', topMd: 1100, baseMd: 1200, grCurveId: 'curve_1', grCurveName: 'GR' },
    { key: 'row_3', wellId: 'well_1', wellName: '15/9-19', zoneName: 'zone_3', topMd: 1200, baseMd: 1300, grCurveId: 'curve_1', grCurveName: 'GR' },
  ]
  const stats = {
    row_1: { p5: 8, p95: 98, min_value: 11, max_value: 145, mean: 50, median: 48 },
    row_2: { p5: 12, p95: 99, min_value: 12, max_value: 146, mean: 51, median: 49 },
    row_3: { p5: 30, p95: 120, min_value: 15, max_value: 150, mean: 60, median: 58 },
  }
  const onRowChange = (key: string, patch: VshaleRowOverride) => setConfig((current) => ({ ...current, endpoint_overrides: mergeRowOverride(current, key, patch) }))
  const onPropagate = (key: string, patch: VshaleRowOverride, direction: 'up' | 'down') => {
    const at = rows.findIndex((row) => row.key === key)
    const targets = direction === 'up' ? rows.slice(0, at) : rows.slice(at + 1)
    setConfig((current) => ({ ...current, endpoint_overrides: targets.reduce<Record<string, VshaleRowOverride>>((overrides, row) => mergeRowOverride({ ...current, endpoint_overrides: overrides }, row.key, patch), current.endpoint_overrides ?? {}) }))
  }
  const onPropagateZone = () => {}
  return <VshalePreviewRows rows={rows} config={config} stats={stats} globalStats={{ p5: 13, p95: 99, min_value: 10, max_value: 150, mean: 49, median: 47 }} onRowChange={onRowChange} onPropagate={onPropagate} onPropagateZone={onPropagateZone} />
}

function ZoneHarness() {
  const [config, setConfig] = useState<VshaleConfig>({ method: 'linear', gr_min_source: 'default_10', gr_max_source: 'default_150', gr_min_manual: null, gr_max_manual: null, zone_clipping: 'endpoints_only', endpoint_overrides: {} })
  const rows = [
    { key: 'row_1', wellId: 'well_1', wellName: 'L05-06', zoneName: 'Zone 1', topMd: 1000, baseMd: 1100, grCurveId: 'curve_1', grCurveName: 'GR' },
    { key: 'row_2', wellId: 'well_2', wellName: 'L05-07', zoneName: 'Zone 1', topMd: 1000, baseMd: 1100, grCurveId: 'curve_2', grCurveName: 'GR' },
    { key: 'row_3', wellId: 'well_3', wellName: 'L05-08', zoneName: 'Zone 2', topMd: 1100, baseMd: 1200, grCurveId: 'curve_3', grCurveName: 'GR' },
  ]
  const stats = {
    row_1: { p5: 8, p95: 98, min_value: 11, max_value: 145, mean: 50, median: 48 },
    row_2: { p5: 18, p95: 108, min_value: 21, max_value: 155, mean: 60, median: 58 },
    row_3: { p5: 28, p95: 118, min_value: 31, max_value: 165, mean: 70, median: 68 },
  }
  const onRowChange = (key: string, patch: VshaleRowOverride) => setConfig((current) => ({ ...current, endpoint_overrides: mergeRowOverride(current, key, patch) }))
  const onPropagate = () => {}
  const onPropagateZone = (key: string, patch: VshaleRowOverride) => {
    const source = rows.find((row) => row.key === key)
    if (!source) return
    const targets = rows.filter((row) => row.zoneName === source.zoneName && row.wellId !== source.wellId)
    setConfig((current) => ({ ...current, endpoint_overrides: targets.reduce<Record<string, VshaleRowOverride>>((overrides, row) => mergeRowOverride({ ...current, endpoint_overrides: overrides }, row.key, patch), current.endpoint_overrides ?? {}) }))
  }
  return <VshalePreviewRows rows={rows} config={config} stats={stats} globalStats={{ p5: 13, p95: 99, min_value: 10, max_value: 150, mean: 49, median: 47 }} onRowChange={onRowChange} onPropagate={onPropagate} onPropagateZone={onPropagateZone} />
}

const click = (node: Element | null | undefined) => act(() => { node?.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
const contextMenu = (node: Element | null | undefined) => act(() => { node?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 24, clientY: 24 })) })

describe('VshalePreviewRows', () => {
  it('switches row sources, propagates values and methods, and can reset them inline', () => {
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    act(() => root.render(<Harness />))
    const buttons = () => Array.from(host.querySelectorAll('button'))
    contextMenu(buttons()[3])
    click(Array.from(document.body.querySelectorAll('button')).find((item) => item.textContent === 'P5'))
    expect(host.textContent).toContain('12.0')
    contextMenu(buttons().find((item) => item.textContent?.includes('12.0')))
    click(Array.from(document.body.querySelectorAll('button')).find((item) => item.textContent === 'Propagate ↑'))
    expect(host.textContent).toContain('8.0')
    contextMenu(buttons().find((item) => item.textContent?.includes('12.0')))
    click(Array.from(document.body.querySelectorAll('button')).find((item) => item.textContent === 'Propagate ↓'))
    expect(host.textContent).toContain('30.0')
    contextMenu(buttons().find((item) => item.textContent === 'Linear'))
    click(Array.from(document.body.querySelectorAll('button')).find((item) => item.textContent === 'Clavier'))
    expect(host.textContent).toContain('Clavier')
    contextMenu(buttons().find((item) => item.textContent === 'Clavier'))
    click(Array.from(document.body.querySelectorAll('button')).find((item) => item.textContent === 'Propagate ↓'))
    expect(host.textContent?.match(/Clavier/g)?.length).toBe(3)
    contextMenu(buttons().find((item) => item.textContent === 'Clavier'))
    click(Array.from(document.body.querySelectorAll('button')).find((item) => item.textContent === 'Reset to global method'))
    expect((host.textContent?.match(/Linear/g)?.length ?? 0) > 0).toBeTruthy()
    contextMenu(buttons().find((item) => item.textContent?.includes('12.0')))
    click(Array.from(document.body.querySelectorAll('button')).find((item) => item.textContent === 'Reset to global'))
    expect(host.textContent).toContain('10.0')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('updates the displayed value after choosing a source while the cell is in edit mode', () => {
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    act(() => root.render(<Harness />))
    const firstMinButton = Array.from(host.querySelectorAll('button')).find((item) => item.textContent?.includes('10.0'))
    click(firstMinButton)
    const input = host.querySelector('input[type="number"]')
    act(() => { input?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 24, clientY: 24 })) })
    click(Array.from(document.body.querySelectorAll('button')).find((item) => item.textContent === 'Mean'))
    expect(host.textContent).toContain('50.0')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('persists a manually typed endpoint value after blur', () => {
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    act(() => root.render(<Harness />))
    const firstMinButton = Array.from(host.querySelectorAll('button')).find((item) => item.textContent?.includes('10.0'))
    click(firstMinButton)
    const input = host.querySelector('input[type="number"]') as HTMLInputElement | null
    act(() => {
      if (!input) return
      input.value = '27'
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    expect(host.textContent).toContain('27.0')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('ignores stale oracle rows after the scope selection changes', () => {
    const selection: ScopeSelection = { well_ids: ['well_1'], dataset_name_filter: ['Main'], curve_name_filter: ['GR'], interval: { mode: 'zones', zonation_dataset_id: 'zonation_1', zone_ids: ['zone_1'] } }
    const requirement: ScopeRequirement = { axis: 'measurement', value: 'gamma_ray', source: 'vshale_hint' }
    const workflow: Workflow = {
      id: 'workflow_1',
      name: 'Workflow',
      nodes: [
        { id: 'scope_1', type: 'scope', position: { x: 0, y: 0 }, widthPx: 360, config: { selection, requirement }, executionMode: 'eager', status: 'done', error: null, outputs: { scope: { contract_version: '1.0', node: 'scope', emitted_at: '2026-04-17T00:00:00.000Z', requirement, selection: { ...selection, well_ids: ['well_1', 'well_2', 'well_3'] }, resolved: [{ well_id: 'well_1', well_name: 'Well 1', dataset_id: 'dataset_1', dataset_name: 'Main', curve_id: 'curve_1', curve_name: 'GR', measurement: 'gamma_ray', point_count: 10, depth_range_md: [1000, 1100], zones: [{ zone_id: 'zone_1', zone_name: 'A', top_md: 1000, base_md: 1010 }] }, { well_id: 'well_2', well_name: 'Well 2', dataset_id: 'dataset_2', dataset_name: 'Main', curve_id: 'curve_2', curve_name: 'GR', measurement: 'gamma_ray', point_count: 10, depth_range_md: [1000, 1100], zones: [{ zone_id: 'zone_2', zone_name: 'B', top_md: 1000, base_md: 1010 }] }] } }, outputConfig: { target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' }, canvasState: 'none', canvasId: null, lastExecutedAt: null },
        { id: 'vshale_1', type: 'vshale', position: { x: 1, y: 0 }, widthPx: 360, config: {}, executionMode: 'eager', status: 'idle', error: null, outputs: {}, outputConfig: { target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' }, canvasState: 'none', canvasId: null, lastExecutedAt: null },
      ],
      edges: [{ id: 'edge_1', sourceNodeId: 'scope_1', sourcePortId: 'scope', targetNodeId: 'vshale_1', targetPortId: 'scope' }],
      lastNodeWidthPx: 360,
      globalExecutionMode: 'eager',
      createdAt: 0,
      modifiedAt: 0,
    }
    const wells: Well[] = []
    expect(resolveVshaleRows(workflow, 'vshale_1', wells)).toEqual([])
  })

  it('filters mixed scope contracts to gamma-ray rows for the Vshale node', () => {
    const selection: ScopeSelection = { well_ids: ['well_1'], dataset_name_filter: ['Main'], curve_name_filter: ['GR', 'SP'], interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] } }
    const requirement: ScopeRequirement = { axis: 'measurement', value: 'gamma_ray', source: 'vshale_hint' }
    const workflow: Workflow = {
      id: 'workflow_1',
      name: 'Workflow',
      nodes: [
        { id: 'scope_1', type: 'scope', position: { x: 0, y: 0 }, widthPx: 360, config: { selection, requirement, requirements: [requirement, { axis: 'measurement', value: 'sp', source: 'user_node_hint' }] }, executionMode: 'eager', status: 'done', error: null, outputs: { scope: { contract_version: '1.1', node: 'scope', emitted_at: '2026-04-17T00:00:00.000Z', requirement, requirements: [requirement, { axis: 'measurement', value: 'sp', source: 'user_node_hint' }], selection, resolved: [{ well_id: 'well_1', well_name: 'Well 1', dataset_id: 'dataset_1', dataset_name: 'Main', curve_id: 'curve_gr', curve_name: 'GR', measurement: 'gamma_ray', point_count: 10, depth_range_md: [1000, 1100], requirement, requirement_index: 0, zones: [] }, { well_id: 'well_1', well_name: 'Well 1', dataset_id: 'dataset_1', dataset_name: 'Main', curve_id: 'curve_sp', curve_name: 'SP', measurement: 'sp', point_count: 10, depth_range_md: [1000, 1100], requirement: { axis: 'measurement', value: 'sp', source: 'user_node_hint' }, requirement_index: 1, zones: [] }] } }, outputConfig: { target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' }, canvasState: 'none', canvasId: null, lastExecutedAt: null },
        { id: 'vshale_1', type: 'vshale', position: { x: 1, y: 0 }, widthPx: 360, config: {}, executionMode: 'eager', status: 'idle', error: null, outputs: {}, outputConfig: { target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' }, canvasState: 'none', canvasId: null, lastExecutedAt: null },
      ],
      edges: [{ id: 'edge_1', sourceNodeId: 'scope_1', sourcePortId: 'scope', targetNodeId: 'vshale_1', targetPortId: 'scope' }],
      lastNodeWidthPx: 360,
      globalExecutionMode: 'eager',
      createdAt: 0,
      modifiedAt: 0,
    }
    expect(resolveVshaleRows(workflow, 'vshale_1', [])).toEqual([
      { key: 'well_1:full', wellId: 'well_1', wellName: 'Well 1', zoneName: 'Full interval', topMd: null, baseMd: null, grCurveId: 'curve_gr', grCurveName: 'GR' },
    ])
  })

  it('propagates GR endpoint values to rows in other wells with the same zone name', () => {
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    act(() => root.render(<ZoneHarness />))
    const zoneOneMin = Array.from(host.querySelectorAll('button')).find((item) => item.textContent?.includes('10.0'))
    contextMenu(zoneOneMin)
    click(Array.from(document.body.querySelectorAll('button')).find((item) => item.textContent === 'Mean'))
    expect(host.textContent).toContain('50.0')
    contextMenu(Array.from(host.querySelectorAll('button')).find((item) => item.textContent?.includes('50.0')))
    click(Array.from(document.body.querySelectorAll('button')).find((item) => item.textContent === 'Propagate zone'))
    expect(host.textContent).toContain('60.0')
    expect(host.textContent).toContain('10.0')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })
})
