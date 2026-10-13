// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { PhitPreviewRows } from './PhitPreviewRows'
import { resolvePhitRows } from './resolvePhitRows'
import { mergeRowOverride, type PhitConfig, type PhitPreviewRow, type PhitRowOverride } from './phitConfig'
import type { Workflow } from '../types'
import type { ScopeRequirement, ScopeSelection } from '../contracts/scopeV1'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const baseConfig: PhitConfig = { rhoMf: 1.0, densityFeature: 'bulk_density', neutronFeature: 'neutron_porosity', curveName: 'PHIT_DN', matrixCurveName: 'RHOMA_DN', depthTolerance: 0.01, writeEnabled: true, row_overrides: {} }

function Harness() {
  const [config, setConfig] = useState<PhitConfig>(baseConfig)
  const rows: PhitPreviewRow[] = [
    { key: 'row_1', wellId: 'well_1', wellName: 'A-1', zoneName: 'Full interval', topMd: null, baseMd: null, densityCurveId: 'den_1', densityCurveName: 'RHOB', neutronCurveId: 'neu_1', neutronCurveName: 'NPHI' },
    { key: 'row_2', wellId: 'well_2', wellName: 'B-1', zoneName: 'Full interval', topMd: null, baseMd: null, densityCurveId: 'den_2', densityCurveName: 'RHOB', neutronCurveId: 'neu_2', neutronCurveName: 'NPHI' },
  ]
  const stats = {
    row_1: { pairedCount: 10, densityCount: 10, neutronCount: 10 },
    row_2: { pairedCount: 8, densityCount: 10, neutronCount: 8 },
  }
  const current = config
  const onRowChange = (key: string, patch: PhitRowOverride) => setConfig((prev) => ({ ...prev, row_overrides: mergeRowOverride(prev, key, patch) }))
  const onPropagate = (key: string, patch: PhitRowOverride, direction: 'up' | 'down') => {
    const at = rows.findIndex((row) => row.key === key)
    const targets = direction === 'up' ? rows.slice(0, at) : rows.slice(at + 1)
    setConfig((prev) => ({ ...prev, row_overrides: targets.reduce<Record<string, PhitRowOverride>>((overrides, row) => mergeRowOverride({ ...prev, row_overrides: overrides }, row.key, patch), prev.row_overrides ?? {}) }))
  }
  const onPropagateZone = () => {}
  return <PhitPreviewRows rows={rows} config={current} stats={stats} onRowChange={onRowChange} onPropagate={onPropagate} onPropagateZone={onPropagateZone} />
}

const click = (node: Element | null | undefined) => act(() => { node?.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
const contextMenu = (node: Element | null | undefined) => act(() => { node?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 24, clientY: 24 })) })

const scopeNode = (outputsScope: unknown, config: Record<string, unknown>) => ({
  id: 'scope_1', type: 'scope', position: { x: 0, y: 0 }, widthPx: 360, config,
  executionMode: 'eager' as const, status: 'done' as const, error: null, outputs: { scope: outputsScope },
  outputConfig: { target: 'parent' as const, datasetName: '', suffix: '', onConflict: 'overwrite' as const },
  canvasState: 'none' as const, canvasId: null, lastExecutedAt: null,
})
const phitNode = () => ({
  id: 'phit_1', type: 'phit', position: { x: 1, y: 0 }, widthPx: 360, config: {},
  executionMode: 'eager' as const, status: 'idle' as const, error: null, outputs: {},
  outputConfig: { target: 'parent' as const, datasetName: '', suffix: '', onConflict: 'overwrite' as const },
  canvasState: 'none' as const, canvasId: null, lastExecutedAt: null,
})

describe('PhitPreviewRows', () => {
  it('persists a typed filtrate, propagates it down, and resets to global', () => {
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    act(() => root.render(<Harness />))
    expect(host.textContent).toContain('10 paired')
    const firstCell = Array.from(host.querySelectorAll('button')).find((item) => item.textContent === '1.00')
    click(firstCell)
    const input = host.querySelector('input[type="number"]') as HTMLInputElement | null
    act(() => {
      if (!input) return
      input.value = '1.25'
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    expect(host.textContent).toContain('1.25')
    contextMenu(Array.from(host.querySelectorAll('button')).find((item) => item.textContent === '1.25'))
    click(Array.from(document.body.querySelectorAll('button')).find((item) => item.textContent === 'Propagate ↓'))
    expect(host.textContent?.match(/1\.25/g)?.length).toBe(2)
    contextMenu(Array.from(host.querySelectorAll('button')).find((item) => item.textContent === '1.25'))
    click(Array.from(document.body.querySelectorAll('button')).find((item) => item.textContent === 'Reset to global'))
    expect(host.textContent).toContain('1.00')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('ignores stale oracle rows after the scope selection changes', () => {
    const selection: ScopeSelection = { well_ids: ['well_1'], dataset_name_filter: ['Main'], curve_name_filter: ['RHOB'], interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] } }
    const workflow: Workflow = {
      id: 'workflow_1', name: 'Workflow',
      nodes: [
        scopeNode({ contract_version: '1.1', node: 'scope', emitted_at: '2026-04-17T00:00:00.000Z', selection: { ...selection, well_ids: ['well_1', 'well_2'] }, resolved: [] }, { selection, requirements: [] }),
        phitNode(),
      ],
      edges: [{ id: 'edge_1', sourceNodeId: 'scope_1', sourcePortId: 'scope', targetNodeId: 'phit_1', targetPortId: 'scope' }],
      lastNodeWidthPx: 360, globalExecutionMode: 'eager', createdAt: 0, modifiedAt: 0,
    }
    expect(resolvePhitRows(workflow, 'phit_1', [])).toEqual([])
  })

  it('pairs density and neutron rows from a mixed scope contract', () => {
    const selection: ScopeSelection = { well_ids: ['well_1'], dataset_name_filter: ['Main'], curve_name_filter: ['RHOB', 'NPHI', 'GR'], interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] } }
    const requirements = [
      { axis: 'measurement' as const, value: 'bulk_density', source: 'phit_hint' as const },
      { axis: 'measurement' as const, value: 'neutron_porosity', source: 'phit_hint' as const },
    ]
    const resolved = (curve_id: string, curve_name: string, measurement: string, requirement: ScopeRequirement) => ({
      well_id: 'well_1', well_name: 'Well 1', dataset_id: 'dataset_1', dataset_name: 'Main', curve_id, curve_name,
      measurement, point_count: 10, depth_range_md: [1000, 1100] as [number, number], requirement, requirement_index: 0, zones: [],
    })
    const workflow: Workflow = {
      id: 'workflow_1', name: 'Workflow',
      nodes: [
        scopeNode({
          contract_version: '1.1', node: 'scope', emitted_at: '2026-04-17T00:00:00.000Z', requirement: requirements[0], requirements, selection,
          resolved: [
            resolved('curve_den', 'RHOB', 'bulk_density', requirements[0]),
            resolved('curve_neu', 'NPHI', 'neutron_porosity', requirements[1]),
            resolved('curve_gr', 'GR', 'gamma_ray', { axis: 'measurement', value: 'gamma_ray', source: null }),
          ],
        }, { selection, requirements }),
        phitNode(),
      ],
      edges: [{ id: 'edge_1', sourceNodeId: 'scope_1', sourcePortId: 'scope', targetNodeId: 'phit_1', targetPortId: 'scope' }],
      lastNodeWidthPx: 360, globalExecutionMode: 'eager', createdAt: 0, modifiedAt: 0,
    }
    expect(resolvePhitRows(workflow, 'phit_1', [])).toEqual([
      { key: 'well_1:full', wellId: 'well_1', wellName: 'Well 1', zoneName: 'Full interval', topMd: null, baseMd: null, densityCurveId: 'curve_den', densityCurveName: 'RHOB', neutronCurveId: 'curve_neu', neutronCurveName: 'NPHI' },
    ])
  })

  it('skips wells missing either pair curve', () => {
    const selection: ScopeSelection = { well_ids: ['well_1'], dataset_name_filter: ['Main'], curve_name_filter: ['RHOB'], interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] } }
    const requirements = [{ axis: 'measurement' as const, value: 'bulk_density', source: 'phit_hint' as const }]
    const workflow: Workflow = {
      id: 'workflow_1', name: 'Workflow',
      nodes: [
        scopeNode({
          contract_version: '1.0', node: 'scope', emitted_at: '2026-04-17T00:00:00.000Z', requirement: requirements[0], selection,
          resolved: [{ well_id: 'well_1', well_name: 'Well 1', dataset_id: 'dataset_1', dataset_name: 'Main', curve_id: 'curve_den', curve_name: 'RHOB', measurement: 'bulk_density', point_count: 10, depth_range_md: [1000, 1100] as [number, number], requirement: requirements[0], requirement_index: 0, zones: [] }],
        }, { selection, requirement: requirements[0] }),
        phitNode(),
      ],
      edges: [{ id: 'edge_1', sourceNodeId: 'scope_1', sourcePortId: 'scope', targetNodeId: 'phit_1', targetPortId: 'scope' }],
      lastNodeWidthPx: 360, globalExecutionMode: 'eager', createdAt: 0, modifiedAt: 0,
    }
    expect(resolvePhitRows(workflow, 'phit_1', [])).toEqual([])
  })
})
