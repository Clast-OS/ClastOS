import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchBackendJson } from '../../lib/backendClient'
import { useAppStore } from '../../shared/stores/appStore'
import { usePlotInstanceStore } from '../../stores/plotInstanceStore'
import { useProjectStore } from '../../shared/stores/projectStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { defaultWorkspaceState } from '../../stores/workspaceState'
import { useCanvasStore } from '../canvas/canvasStore'
import { getCanvasPreviewCurveData } from '../canvas/canvasPreviewCurveData'
import { useWorkflowStore } from '../workflow/store'
import { createUserNodeWellCanvasPlan, launchUserNodeWellCanvas, syncUserNodeWellCanvasOutputCurve, useUserNodeWellCanvasSync } from './userNodeWellCanvas'
import { userNodeFixture } from './userNodeTestFixture'
import type { UserNodeRunResult } from './types'

type ApiMock = ((...args: unknown[]) => unknown) & {
  mock: { calls: unknown[][] }
  mockReset: () => void
  mockResolvedValue: (value: unknown) => void
}

const apiMocks = (vi as unknown as { hoisted: <T>(factory: () => T) => T }).hoisted(() => ({
  runAndPersistUserNode: vi.fn() as ApiMock,
  runScopedAndPersistUserNode: vi.fn() as ApiMock,
}))

vi.mock('../../lib/backendClient', () => ({
  fetchBackendJson: vi.fn(),
}))

vi.mock('./api', () => apiMocks)

describe('createUserNodeWellCanvasPlan', () => {
  beforeEach(() => {
    useProjectStore.setState({
      wells: [{ well_id: 'well-1', well_name: 'A-1', datasets: [] }],
    })
    useWorkspaceStore.setState(defaultWorkspaceState())
    useAppStore.setState({ currentView: 'home' })
    useCanvasStore.getState().resetCanvasState()
    usePlotInstanceStore.setState({ hasHydrated: true, instances: {} })
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    apiMocks.runAndPersistUserNode.mockReset()
    apiMocks.runScopedAndPersistUserNode.mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('creates guide bindings for single-input endpoint nodes', () => {
    const plan = createUserNodeWellCanvasPlan({
      mode: 'direct',
      node: {
        ...userNodeFixture,
        name: 'VShale from SP',
        inputs: [{
          id: 'sp',
          label: 'SP',
          type: 'Curve',
          required: true,
          multiple: false,
          requirements: { dataset_types: [], measurements: ['sp'], curve_names: [] },
        }],
        params: [
          { id: 'sp_clean', label: 'SP Clean', type: 'number', default: -50, options: [], scope: 'input:sp', endpoint: 'min' },
          { id: 'sp_shale', label: 'SP Shale', type: 'number', default: -10, options: [], scope: 'input:sp', endpoint: 'max' },
        ],
      },
      result: result([{ curve_id: 'out-1', curve_name: 'VSH_SP', well_id: 'well-1', dataset_id: 'dataset-1', source_curve_id: 'curve-sp' }]),
      params: { sp_clean: -45, sp_shale: -8 },
      inputs: { sp: { curve_id: 'curve-sp', well_id: 'well-1', dataset_id: 'dataset-1' } },
      outputConfig: { target: 'parent', suffix: '', onConflict: 'overwrite' },
    })

    expect(plan?.wellName).toBe('A-1')
    expect(plan?.inputCurveId).toBe('curve-sp')
    expect(plan?.guides[0]?.label).toBe('SP Clean')
    expect(plan?.guides[0]?.paramId).toBe('sp_clean')
    expect(plan?.guides[0]?.endpoint).toBe('min')
    expect(plan?.guides[0]?.source).toBe('manual')
    expect(plan?.guides[0]?.value).toBe(-45)
    expect(plan?.guides[0]?.sourceId).toBe('sp_clean_source')
    expect(plan?.guides[0]?.manualId).toBe('sp_clean_manual')
    expect(plan?.guides[0]?.manualValue).toBe(-45)
    expect(plan?.guides[1]?.label).toBe('SP Shale')
    expect(plan?.guides[1]?.paramId).toBe('sp_shale')
    expect(plan?.guides[1]?.endpoint).toBe('max')
    expect(plan?.guides[1]?.source).toBe('manual')
    expect(plan?.guides[1]?.value).toBe(-8)
    expect(plan?.binding?.nodeId).toBe('vsh')
  })

  it('uses manual endpoint values when workflow params only store source/manual fields', () => {
    const plan = createUserNodeWellCanvasPlan({
      mode: 'scoped',
      node: {
        ...userNodeFixture,
        name: 'VShale from SP',
        inputs: [{
          id: 'sp',
          label: 'SP',
          type: 'Curve',
          required: true,
          multiple: false,
          requirements: { dataset_types: [], measurements: ['sp'], curve_names: [] },
        }],
        params: [
          { id: 'sp_clean', label: 'SP Clean', type: 'number', default: -50, options: [], scope: 'input:sp', endpoint: 'min' },
          { id: 'sp_shale', label: 'SP Shale', type: 'number', default: -10, options: [], scope: 'input:sp', endpoint: 'max' },
        ],
      },
      result: result([{ curve_id: 'out-1', curve_name: 'VSH_SP', well_id: 'well-1', dataset_id: 'dataset-1', source_curve_id: 'curve-sp' }]),
      params: { sp_clean_source: 'manual', sp_clean_manual: -41.5, sp_shale_source: 'manual', sp_shale_manual: -6.2 },
      scope: { resolved: [{ curve_id: 'curve-sp', well_id: 'well-1', dataset_id: 'dataset-1', curve_name: 'SP', measurement: 'sp' }] },
    })

    expect(plan?.guides[0]?.label).toBe('SP Clean')
    expect(plan?.guides[0]?.source).toBe('manual')
    expect(plan?.guides[0]?.value).toBe(-41.5)
    expect(plan?.guides[0]?.manualValue).toBe(-41.5)
    expect(plan?.guides[1]?.label).toBe('SP Shale')
    expect(plan?.guides[1]?.source).toBe('manual')
    expect(plan?.guides[1]?.value).toBe(-6.2)
    expect(plan?.guides[1]?.manualValue).toBe(-6.2)
  })

  it('creates guide bindings for scoped endpoint params when the node has multiple curve inputs', () => {
    const plan = createUserNodeWellCanvasPlan({
      mode: 'scoped',
      node: {
        ...userNodeFixture,
        inputs: [
          {
            id: 'gr',
            label: 'GR',
            type: 'Curve',
            required: true,
            multiple: false,
            requirements: { dataset_types: [], measurements: ['gamma_ray'], curve_names: [] },
          },
          {
            id: 'rhob',
            label: 'RHOB',
            type: 'Curve',
            required: true,
            multiple: false,
            requirements: { dataset_types: [], measurements: ['bulk_density'], curve_names: [] },
          },
        ],
        params: [{ id: 'gr_min', label: 'GR Min', type: 'number', default: 10, options: [], scope: 'input:gr', endpoint: 'min' }],
      },
      result: result([{ curve_id: 'out-1', curve_name: 'VSH', well_id: 'well-1', dataset_id: 'dataset-1', source_curve_id: 'curve-gr' }]),
      params: { gr_min: 12 },
      scope: {
        resolved: [
          { well_id: 'well-1', dataset_id: 'dataset-1', curve_id: 'curve-gr', measurement: 'gamma_ray' },
          { well_id: 'well-1', dataset_id: 'dataset-1', curve_id: 'curve-rhob', measurement: 'bulk_density' },
        ],
      },
    })

    expect(plan?.inputCurveId).toBe('curve-gr')
    expect(plan?.guides[0]?.label).toBe('GR Min')
    expect(plan?.guides[0]?.paramId).toBe('gr_min')
    expect(plan?.guides[0]?.value).toBe(12)
    expect(plan?.binding?.nodeId).toBe('vsh')
  })

  it('uses input-scoped numeric parameters instead of guessing from labels', () => {
    const plan = createUserNodeWellCanvasPlan({
      mode: 'direct',
      node: {
        ...userNodeFixture,
        inputs: [{
          id: 'nphi',
          label: 'NPHI',
          type: 'Curve',
          required: true,
          multiple: false,
          requirements: { dataset_types: [], measurements: ['neutron_porosity'], curve_names: [] },
        }],
        params: [
          { id: 'nphi_clean_name_only', label: 'Clean label but no endpoint', type: 'number', default: 0.12, options: [], scope: 'input:nphi' },
          { id: 'global_max_name_only', label: 'Global Max label should not plot', type: 'number', default: 99, options: [], scope: null },
          { id: 'wrong_input_shale_name', label: 'Shale label wrong input', type: 'number', default: 2.7, options: [], scope: 'input:rhob' },
        ],
      },
      result: result([{ curve_id: 'out-1', curve_name: 'PHI', well_id: 'well-1', dataset_id: 'dataset-1', source_curve_id: 'curve-nphi' }]),
      params: { nphi_clean_name_only: 0.18, global_max_name_only: 123, wrong_input_shale_name: 2.55 },
      inputs: { nphi: { curve_id: 'curve-nphi', well_id: 'well-1', dataset_id: 'dataset-1' } },
      outputConfig: { target: 'parent', suffix: '', onConflict: 'overwrite' },
    })

    expect(plan?.guides.length).toBe(1)
    expect(plan?.guides[0]?.paramId).toBe('nphi_clean_name_only')
    expect(plan?.guides[0]?.endpoint).toBe('value')
    expect(plan?.guides[0]?.value).toBe(0.18)
  })

  it('infers the scoped input curve for single-input workflow runs without source_curve_id', () => {
    const plan = createUserNodeWellCanvasPlan({
      mode: 'scoped',
      node: {
        ...userNodeFixture,
        name: 'VShale from SP',
        inputs: [{
          id: 'sp',
          label: 'SP',
          type: 'Curve',
          required: true,
          multiple: false,
          requirements: { dataset_types: [], measurements: ['sp'], curve_names: [] },
        }],
        params: [
          { id: 'sp_clean', label: 'SP Clean', type: 'number', default: -50, options: [], scope: 'input:sp', endpoint: 'min' },
          { id: 'sp_shale', label: 'SP Shale', type: 'number', default: -10, options: [], scope: 'input:sp', endpoint: 'max' },
        ],
      },
      result: result([{ curve_id: 'out-1', curve_name: 'VSH_SP', well_id: 'well-1', dataset_id: 'dataset-1' }]),
      params: { sp_clean: -42, sp_shale: -7 },
      scope: {
        resolved: [
          { well_id: 'well-1', dataset_id: 'dataset-1', curve_id: 'curve-rt', curve_name: 'RT', measurement: 'deep_resistivity' },
          { well_id: 'well-1', dataset_id: 'dataset-1', curve_id: 'curve-sp', curve_name: 'SP', measurement: 'sp' },
          { well_id: 'well-2', dataset_id: 'dataset-2', curve_id: 'curve-sp-2', curve_name: 'SP', measurement: 'sp' },
        ],
      },
    })

    expect(plan?.inputCurveId).toBe('curve-sp')
    expect(plan?.guides[0]?.label).toBe('SP Clean')
    expect(plan?.guides[0]?.value).toBe(-42)
    expect(plan?.guides[1]?.label).toBe('SP Shale')
    expect(plan?.guides[1]?.value).toBe(-7)
    expect(plan?.binding?.mode).toBe('scoped')
  })

  it('uses the workflow table row values, including zones, for guide lines', async () => {
    ;(fetchBackendJson as unknown as { mockImplementation: (value: (url: string) => unknown) => void }).mockImplementation((url: string) => {
      if (url.startsWith('/curves?well_id=')) {
        return Promise.resolve([
          { curve_id: 'sp1', curve_name: 'SP', unit: 'mV', depth_from: 1000, depth_to: 1003 },
          { curve_id: 'out-1', curve_name: 'VSH_SP', unit: 'v/v', depth_from: 1000, depth_to: 1003 },
        ])
      }
      if (url.startsWith('/curve-data/out-1')) {
        return Promise.resolve({
          depth: [1000, 1001, 1002, 1003],
          value: [0.1, 0.2, 0.3, 0.4],
        })
      }
      if (url.startsWith('/curve-data/sp1')) {
        return Promise.resolve({
          depth: [1000, 1001, 1002, 1003],
          value: [-70, -56.76, -8.06, -5],
        })
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`))
    })

    const canvasId = await launchUserNodeWellCanvas({
      mode: 'scoped',
      node: {
        ...userNodeFixture,
        name: 'VShale from SP',
        inputs: [{
          id: 'sp',
          label: 'SP',
          type: 'Curve',
          required: true,
          multiple: false,
          requirements: { dataset_types: [], measurements: ['sp'], curve_names: [] },
        }],
        params: [
          { id: 'sp_clean', label: 'SP Clean Zone', type: 'number', default: -50, options: [], scope: 'input:sp', endpoint: 'min' },
          { id: 'sp_shale', label: 'SP Shale Zone', type: 'number', default: -10, options: [], scope: 'input:sp', endpoint: 'max' },
        ],
      },
      result: result([{ curve_id: 'out-1', curve_name: 'VSH_SP', well_id: 'well-1', dataset_id: 'dataset-1', source_curve_id: 'sp1' }]),
      params: {
        sp_clean_source: 'p5',
        sp_shale_source: 'p95',
        endpoint_overrides: {
          'well-1:zone-a': {
            sp_clean_source: 'manual',
            sp_clean_manual: -56.76,
            sp_shale_source: 'manual',
            sp_shale_manual: -8.06,
          },
        },
      },
      scope: {
        resolved: [{
          well_id: 'well-1',
          well_name: 'A-1',
          dataset_id: 'dataset-1',
          dataset_name: 'Main',
          curve_id: 'sp1',
          curve_name: 'SP',
          measurement: 'sp',
          zones: [{ zone_id: 'zone-a', zone_name: 'Reservoir', top_md: 1001, base_md: 1002 }],
        }],
      },
      outputConfig: { target: 'parent', suffix: '', onConflict: 'overwrite' },
    })

    const canvas = useCanvasStore.getState().canvases.find((item) => item.canvasId === canvasId)
    const panel = canvas?.panels[0]
    const inputTrack = panel?.tracks[0]
    const outputTrack = panel?.tracks[1]
    const guideValues = inputTrack?.curves.slice(1).map((curve) => curve.fill?.referenceValue)

    expect(panel?.tracks.length).toBe(2)
    expect(inputTrack?.curves.length).toBe(3)
    expect(guideValues).toEqual([-56.76, -8.06])
    expect(inputTrack?.curves[1]?.fill?.opacity).toBe(0)
    expect(inputTrack?.curves[2]?.fill?.opacity).toBe(0)
    expect(inputTrack?.curves[1]?.meta?.userNodeWellCanvasGuide).toBeTruthy()
    expect(inputTrack?.curves[2]?.meta?.userNodeWellCanvasGuide).toBeTruthy()
    expect(outputTrack?.curves.length).toBe(1)
    expect(outputTrack?.curves[0]?.curveId).toBe('out-1')
    expect(outputTrack?.label).toBe('VSH_SP')
    expect(outputTrack?.meta?.hideCurveHeaders).toBe(undefined)
    const binding = inputTrack?.meta?.userNodeWellCanvasBinding as { scopedRowKey?: string } | undefined
    expect(binding?.scopedRowKey).toBe('well-1:zone-a')
  })

  it('launches a multiwell canvas when the workflow table contains multiple wells', async () => {
    useProjectStore.setState({
      wells: [
        { well_id: 'well-1', well_name: 'A-1', datasets: [] },
        { well_id: 'well-2', well_name: 'B-2', datasets: [] },
        { well_id: 'well-3', well_name: 'C-3', datasets: [] },
      ],
    })
    ;(fetchBackendJson as unknown as { mockImplementation: (value: (url: string) => unknown) => void }).mockImplementation((url: string) => {
      if (url === '/curves?well_id=well-1') {
        return Promise.resolve([
          { curve_id: 'sp1', curve_name: 'SP', unit: 'mV', depth_from: 1000, depth_to: 1003 },
          { curve_id: 'out-1', curve_name: 'VSH_SP', unit: 'v/v', depth_from: 1000, depth_to: 1003 },
        ])
      }
      if (url === '/curves?well_id=well-2') {
        return Promise.resolve([
          { curve_id: 'sp2', curve_name: 'SP', unit: 'mV', depth_from: 2000, depth_to: 2003 },
          { curve_id: 'out-2', curve_name: 'VSH_SP', unit: 'v/v', depth_from: 2000, depth_to: 2003 },
        ])
      }
      if (url === '/curves?well_id=well-3') {
        return Promise.resolve([
          { curve_id: 'sp3', curve_name: 'SP', unit: 'mV', depth_from: 3000, depth_to: 3003 },
        ])
      }
      if (url.startsWith('/curve-data/sp1')) return Promise.resolve({ depth: [1000, 1001], value: [-50, -10] })
      if (url.startsWith('/curve-data/sp2')) return Promise.resolve({ depth: [2000, 2001], value: [-45, -5] })
      if (url.startsWith('/curve-data/sp3')) return Promise.resolve({ depth: [3000, 3001], value: [-40, -4] })
      return Promise.reject(new Error(`Unexpected fetch: ${url}`))
    })

    const canvasId = await launchUserNodeWellCanvas({
      mode: 'scoped',
      node: {
        ...userNodeFixture,
        name: 'VShale from SP',
        inputs: [{
          id: 'sp',
          label: 'SP',
          type: 'Curve',
          required: true,
          multiple: false,
          requirements: { dataset_types: [], measurements: ['sp'], curve_names: [] },
        }],
        params: [
          { id: 'sp_clean', label: 'SP Clean', type: 'number', default: -50, options: [], scope: 'input:sp', endpoint: 'min' },
          { id: 'sp_shale', label: 'SP Shale', type: 'number', default: -10, options: [], scope: 'input:sp', endpoint: 'max' },
        ],
      },
      result: result(
        [
          { curve_id: 'out-1', curve_name: 'VSH_SP', well_id: 'well-1', dataset_id: 'dataset-1', source_curve_id: 'sp1' },
          { curve_id: 'out-2', curve_name: 'VSH_SP', well_id: 'well-2', dataset_id: 'dataset-2', source_curve_id: 'sp2' },
        ],
        { curves: [
          { name: 'VSH_SP', unit: 'v/v', depth: [1000, 1001], values: [0.1, 0.2] },
          { name: 'VSH_SP', unit: 'v/v', depth: [2000, 2001], values: [0.3, 0.4] },
        ] },
      ),
      params: {
        endpoint_overrides: {
          'well-1:full': { sp_clean_source: 'manual', sp_clean_manual: -50, sp_shale_source: 'manual', sp_shale_manual: -10 },
          'well-2:full': { sp_clean_source: 'manual', sp_clean_manual: -45, sp_shale_source: 'manual', sp_shale_manual: -5 },
          'well-3:full': { sp_clean_source: 'manual', sp_clean_manual: -40, sp_shale_source: 'manual', sp_shale_manual: -4 },
        },
      },
      scope: {
        resolved: [
          { well_id: 'well-1', well_name: 'A-1', dataset_id: 'dataset-1', curve_id: 'sp1', curve_name: 'SP', measurement: 'sp' },
          { well_id: 'well-2', well_name: 'B-2', dataset_id: 'dataset-2', curve_id: 'sp2', curve_name: 'SP', measurement: 'sp' },
          { well_id: 'well-3', well_name: 'C-3', dataset_id: 'dataset-3', curve_id: 'sp3', curve_name: 'SP', measurement: 'sp' },
        ],
      },
      outputConfig: { target: 'parent', suffix: '', onConflict: 'overwrite' },
    })

    const canvas = useCanvasStore.getState().canvases.find((item) => item.canvasId === canvasId)
    const tracks = canvas?.panels[0]?.tracks ?? []

    expect(canvas?.name).toContain('Multiwell (3 wells)')
    expect(tracks.length).toBe(5)
    expect(tracks.map((track) => track.curves[0]?.wellId)).toEqual(['well-1', 'well-1', 'well-2', 'well-2', 'well-3'])
    expect(tracks.map((track) => track.label)).toEqual(['SP', 'VSH_SP', 'SP', 'VSH_SP', 'SP'])
    expect(tracks[4]?.curves.slice(1).map((curve) => curve.fill?.referenceValue)).toEqual([-40, -4])
    expect(canvas?.masterViewport).toEqual({ depthFrom: 1000, depthTo: 3003 })
    expect(getCanvasPreviewCurveData('out-1')?.value).toEqual([0.1, 0.2])
    expect(getCanvasPreviewCurveData('out-2')?.value).toEqual([0.3, 0.4])
  })

  it('launches interactive tracks for multiple input variable nodes', async () => {
    ;(fetchBackendJson as unknown as { mockImplementation: (value: (url: string) => unknown) => void }).mockImplementation((url: string) => {
      if (url.startsWith('/curves?well_id=')) {
        return Promise.resolve([
          { curve_id: 'curve-gr', curve_name: 'GR', unit: 'gAPI', depth_from: 1000, depth_to: 1002 },
          { curve_id: 'curve-rhob', curve_name: 'RHOB', unit: 'g/cc', depth_from: 1000, depth_to: 1002 },
          { curve_id: 'out-1', curve_name: 'VSH_MULTI', unit: 'v/v', depth_from: 1000, depth_to: 1002 },
        ])
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`))
    })

    const canvasId = await launchUserNodeWellCanvas({
      mode: 'direct',
      node: {
        ...userNodeFixture,
        name: 'Multi Input VShale',
        inputs: [
          {
            id: 'gr',
            label: 'GR',
            type: 'Curve',
            required: true,
            multiple: false,
            requirements: { dataset_types: [], measurements: ['gamma_ray'], curve_names: [] },
          },
          {
            id: 'rhob',
            label: 'RHOB',
            type: 'Curve',
            required: true,
            multiple: false,
            requirements: { dataset_types: [], measurements: ['bulk_density'], curve_names: [] },
          },
        ],
        params: [
          { id: 'gr_min', label: 'GR Min', type: 'number', default: 10, options: [], scope: 'input:gr', endpoint: 'min' },
          { id: 'gr_max', label: 'GR Max', type: 'number', default: 150, options: [], scope: 'input:gr', endpoint: 'max' },
          { id: 'gr_matrix', label: 'GR Matrix', type: 'number', default: 90, options: [], scope: 'input:gr' },
          { id: 'rhob_min', label: 'RHOB Min', type: 'number', default: 1.95, options: [], scope: 'input:rhob', endpoint: 'min' },
          { id: 'rhob_max', label: 'RHOB Max', type: 'number', default: 2.65, options: [], scope: 'input:rhob', endpoint: 'max' },
          { id: 'rhob_matrix', label: 'RHOB Matrix', type: 'number', default: 2.71, options: [], scope: 'input:rhob' },
        ],
      },
      result: result(
        [{ curve_id: 'out-1', curve_name: 'VSH_MULTI', well_id: 'well-1', dataset_id: 'dataset-1', source_curve_id: 'curve-gr' }],
        { curves: [{ name: 'VSH_MULTI', unit: 'v/v', depth: [1000, 1001, 1002], values: [0.1, 0.3, 0.5] }] },
      ),
      params: { gr_min: 12, gr_max: 135, gr_matrix: 88, rhob_min: 2.05, rhob_max: 2.7, rhob_matrix: 2.72 },
      inputs: {
        gr: { curve_id: 'curve-gr', well_id: 'well-1', dataset_id: 'dataset-1' },
        rhob: { curve_id: 'curve-rhob', well_id: 'well-1', dataset_id: 'dataset-1' },
      },
      outputConfig: { target: 'parent', suffix: '', onConflict: 'overwrite' },
    })

    const canvas = useCanvasStore.getState().canvases.find((item) => item.canvasId === canvasId)
    const tracks = canvas?.panels[0]?.tracks ?? []

    expect(tracks.map((track) => track.label)).toEqual(['GR', 'RHOB', 'VSH_MULTI'])
    expect(tracks[0]?.curves.map((curve) => curve.curveName)).toEqual(['GR', 'GR', 'GR', 'GR'])
    expect(tracks[0]?.curves[1]?.fill?.referenceValue).toBe(12)
    expect((tracks[0]?.curves[1]?.meta?.userNodeWellCanvasGuide as { paramId?: string } | undefined)?.paramId).toBe('gr_min')
    expect(tracks[0]?.curves[2]?.fill?.referenceValue).toBe(135)
    expect((tracks[0]?.curves[2]?.meta?.userNodeWellCanvasGuide as { paramId?: string } | undefined)?.paramId).toBe('gr_max')
    expect(tracks[0]?.curves[3]?.fill?.referenceValue).toBe(88)
    expect((tracks[0]?.curves[3]?.meta?.userNodeWellCanvasGuide as { paramId?: string } | undefined)?.paramId).toBe('gr_matrix')
    expect(tracks[1]?.curves.map((curve) => curve.curveName)).toEqual(['RHOB', 'RHOB', 'RHOB', 'RHOB'])
    expect(tracks[1]?.curves[1]?.fill?.referenceValue).toBe(2.05)
    expect((tracks[1]?.curves[1]?.meta?.userNodeWellCanvasGuide as { paramId?: string } | undefined)?.paramId).toBe('rhob_min')
    expect(tracks[1]?.curves[2]?.fill?.referenceValue).toBe(2.7)
    expect((tracks[1]?.curves[2]?.meta?.userNodeWellCanvasGuide as { paramId?: string } | undefined)?.paramId).toBe('rhob_max')
    expect(tracks[1]?.curves[3]?.fill?.referenceValue).toBe(2.72)
    expect((tracks[1]?.curves[3]?.meta?.userNodeWellCanvasGuide as { paramId?: string } | undefined)?.paramId).toBe('rhob_matrix')
    expect(tracks[0]?.meta?.userNodeWellCanvasBinding).toBeTruthy()
    expect(tracks[1]?.meta?.userNodeWellCanvasBinding).toBeTruthy()
    expect(getCanvasPreviewCurveData('out-1')?.value).toEqual([0.1, 0.3, 0.5])
  })

  it('creates the output track when the saved output is not yet in the curve catalog', async () => {
    ;(fetchBackendJson as unknown as { mockImplementation: (value: (url: string) => unknown) => void }).mockImplementation((url: string) => {
      if (url.startsWith('/curves?well_id=')) {
        return Promise.resolve([
          { curve_id: 'curve-sp', curve_name: 'SP', unit: 'mV', depth_from: 1000, depth_to: 1002 },
        ])
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`))
    })

    const canvasId = await launchUserNodeWellCanvas({
      mode: 'direct',
      node: {
        ...userNodeFixture,
        name: 'VShale from SP',
        inputs: [{
          id: 'sp',
          label: 'SP',
          type: 'Curve',
          required: true,
          multiple: false,
          requirements: { dataset_types: [], measurements: ['sp'], curve_names: [] },
        }],
        params: [
          { id: 'sp_clean', label: 'SP Clean', type: 'number', default: -50, options: [], scope: 'input:sp', endpoint: 'min' },
          { id: 'sp_shale', label: 'SP Shale', type: 'number', default: -10, options: [], scope: 'input:sp', endpoint: 'max' },
        ],
      },
      result: result(
        [{ curve_id: 'out-fresh', curve_name: 'VSH_SP', well_id: 'well-1', dataset_id: 'dataset-1', source_curve_id: 'curve-sp', unit: 'v/v' }],
        { curves: [{ name: 'VSH_SP', unit: 'v/v', depth: [1000, 1001, 1002], values: [0.1, 0.2, 0.3] }] },
      ),
      params: { sp_clean: -45, sp_shale: -8 },
      inputs: { sp: { curve_id: 'curve-sp', well_id: 'well-1', dataset_id: 'dataset-1' } },
    })

    const canvas = useCanvasStore.getState().canvases.find((item) => item.canvasId === canvasId)
    const tracks = canvas?.panels[0]?.tracks ?? []
    expect(tracks.length).toBe(2)
    expect(tracks[1]?.label).toBe('VSH_SP')
    expect(tracks[1]?.meta?.hideCurveHeaders).toBe(undefined)
    expect(tracks[1]?.curves[0]?.curveId).toBe('out-fresh')
    expect(tracks[1]?.curves[0]?.unit).toBe('v/v')
    expect(getCanvasPreviewCurveData('out-fresh')?.value).toEqual([0.1, 0.2, 0.3])
  })

  it('retargets the launched output track even when the rerun result has no replaced curve id', async () => {
    ;(fetchBackendJson as unknown as { mockImplementation: (value: (url: string) => unknown) => void }).mockImplementation((url: string) => {
      if (url.startsWith('/curves?well_id=')) {
        return Promise.resolve([
          { curve_id: 'curve-sp', curve_name: 'SP', unit: 'mV', depth_from: 1000, depth_to: 1002 },
          { curve_id: 'out-1', curve_name: 'VSH_SP', unit: 'v/v', depth_from: 1000, depth_to: 1002 },
        ])
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`))
    })

    const canvasId = await launchUserNodeWellCanvas({
      mode: 'direct',
      node: {
        ...userNodeFixture,
        name: 'VShale from SP',
        inputs: [{
          id: 'sp',
          label: 'SP',
          type: 'Curve',
          required: true,
          multiple: false,
          requirements: { dataset_types: [], measurements: ['sp'], curve_names: [] },
        }],
        params: [
          { id: 'sp_clean', label: 'SP Clean', type: 'number', default: -50, options: [], scope: 'input:sp', endpoint: 'min' },
          { id: 'sp_shale', label: 'SP Shale', type: 'number', default: -10, options: [], scope: 'input:sp', endpoint: 'max' },
        ],
      },
      result: result([{ curve_id: 'out-1', curve_name: 'VSH_SP', well_id: 'well-1', dataset_id: 'dataset-1', source_curve_id: 'curve-sp' }]),
      params: { sp_clean: -45, sp_shale: -8 },
      inputs: { sp: { curve_id: 'curve-sp', well_id: 'well-1', dataset_id: 'dataset-1' } },
      outputConfig: { target: 'parent', suffix: '', onConflict: 'overwrite' },
    })

    const canvas = useCanvasStore.getState().canvases.find((item) => item.canvasId === canvasId)
    const inputTrackMeta = canvas?.panels[0]?.tracks[0]?.meta
    const bindingId = typeof inputTrackMeta?.userNodeWellCanvasBinding === 'object' && inputTrackMeta.userNodeWellCanvasBinding && 'bindingId' in inputTrackMeta.userNodeWellCanvasBinding
      ? String((inputTrackMeta.userNodeWellCanvasBinding as { bindingId: string }).bindingId)
      : null

    expect(bindingId).toBeTruthy()
    const remaps: unknown[] = []
    const onRemap = (event: Event) => remaps.push((event as CustomEvent).detail)
    window.addEventListener('clastos:curve-remapped', onRemap)
    await syncUserNodeWellCanvasOutputCurve(bindingId as string, { curve_id: 'out-2', curve_name: 'VSH_SP' })
    window.removeEventListener('clastos:curve-remapped', onRemap)

    const nextCanvas = useCanvasStore.getState().canvases.find((item) => item.canvasId === canvasId)
    expect(nextCanvas?.panels[0]?.tracks[1]?.curves[0]?.curveId).toBe('out-2')
    expect(nextCanvas?.panels[0]?.tracks[1]?.curves[0]?.curveName).toBe('VSH_SP')
    expect(remaps).toEqual([{ replacedCurves: [{ curve_id: 'out-2', curve_name: 'VSH_SP', replaced_curve_id: 'out-1' }] }])
  })

  it('updates workflow endpoint overrides and reruns when guide baselines move', async () => {
    vi.useFakeTimers()
    apiMocks.runScopedAndPersistUserNode.mockResolvedValue(result(
      [{ curve_id: 'out-2', curve_name: 'VSH_SP', well_id: 'well-1', dataset_id: 'dataset-1', source_curve_id: 'curve-sp' }],
      { curves: [{ name: 'VSH_SP', unit: 'v/v', depth: [1000, 1001], values: [0.4, 0.6] }] },
    ))
    const workflowId = useWorkflowStore.getState().createWorkflow('Workflow')
    const workflowNodeId = useWorkflowStore.getState().addNode(workflowId, 'user_node:vsh', { x: 0, y: 0 }, {
      params: { endpoint_overrides: { 'well-1:zone-a': { sp_clean_source: 'p5' } } },
    })
    const initialCanvas = syncCanvas(workflowId, workflowNodeId, -56.76)
    const movedCanvas = syncCanvas(workflowId, workflowNodeId, -60.5)
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)

    try {
      await act(async () => {
        root.render(createElement(SyncHarness, { canvas: initialCanvas }))
        await flush()
      })
      await act(async () => {
        root.render(createElement(SyncHarness, { canvas: movedCanvas }))
        await flush()
      })
      await act(async () => {
        vi.advanceTimersByTime(260)
        await flush()
      })

      const params = useWorkflowStore.getState().getNode(workflowId, workflowNodeId)?.config.params as { endpoint_overrides: Record<string, Record<string, unknown>> }
      expect(params.endpoint_overrides['well-1:zone-a']).toEqual({
        sp_clean_source: 'manual',
        sp_clean: -60.5,
        sp_clean_manual: -60.5,
      })
      const call = apiMocks.runScopedAndPersistUserNode.mock.calls[0] as [string, { params: Record<string, unknown> }]
      expect(call[0]).toBe('vsh')
      expect(call[1].params).toHaveProperty('endpoint_overrides')
      expect((call[1].params.endpoint_overrides as Record<string, unknown>)['well-1:zone-a']).toEqual({
        sp_clean_source: 'manual',
        sp_clean: -60.5,
        sp_clean_manual: -60.5,
      })
      expect(useWorkflowStore.getState().getNode(workflowId, workflowNodeId)?.status).toBe('done')
      expect(getCanvasPreviewCurveData('out-2')?.value).toEqual([0.4, 0.6])
    } finally {
      await act(async () => root.unmount())
      host.remove()
      vi.useRealTimers()
    }
  })

  it('waits until endpoint dragging finishes before rerunning the workflow node', async () => {
    vi.useFakeTimers()
    apiMocks.runScopedAndPersistUserNode.mockResolvedValue(result(
      [{ curve_id: 'out-2', curve_name: 'VSH_SP', well_id: 'well-1', dataset_id: 'dataset-1', source_curve_id: 'curve-sp' }],
      { curves: [{ name: 'VSH_SP', unit: 'v/v', depth: [1000, 1001], values: [0.5, 0.7] }] },
    ))
    const workflowId = useWorkflowStore.getState().createWorkflow('Workflow')
    const workflowNodeId = useWorkflowStore.getState().addNode(workflowId, 'user_node:vsh', { x: 0, y: 0 }, {
      params: { endpoint_overrides: { 'well-1:zone-a': { sp_clean_source: 'p5' } } },
    })
    const initialCanvas = syncCanvas(workflowId, workflowNodeId, -56.76)
    const movedCanvas = syncCanvas(workflowId, workflowNodeId, -62.25)
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)

    try {
      await act(async () => {
        root.render(createElement(SyncHarness, { canvas: initialCanvas }))
        await flush()
      })
      await act(async () => {
        root.render(createElement(SyncHarness, { canvas: movedCanvas, suspended: true }))
        await flush()
      })
      await act(async () => {
        vi.advanceTimersByTime(500)
        await flush()
      })

      expect(apiMocks.runScopedAndPersistUserNode.mock.calls.length).toBe(0)
      expect(useWorkflowStore.getState().getNode(workflowId, workflowNodeId)?.config.params).toHaveProperty('endpoint_overrides')
      expect((useWorkflowStore.getState().getNode(workflowId, workflowNodeId)?.config.params as { endpoint_overrides: Record<string, Record<string, unknown>> }).endpoint_overrides['well-1:zone-a']).toEqual({
        sp_clean_source: 'manual',
        sp_clean: -62.25,
        sp_clean_manual: -62.25,
      })

      await act(async () => {
        root.render(createElement(SyncHarness, { canvas: movedCanvas, suspended: false }))
        await flush()
      })
      await act(async () => {
        vi.advanceTimersByTime(260)
        await flush()
      })

      expect(apiMocks.runScopedAndPersistUserNode.mock.calls.length).toBe(1)
      const params = useWorkflowStore.getState().getNode(workflowId, workflowNodeId)?.config.params as { endpoint_overrides: Record<string, Record<string, unknown>> }
      expect(params.endpoint_overrides['well-1:zone-a']).toEqual({
        sp_clean_source: 'manual',
        sp_clean: -62.25,
        sp_clean_manual: -62.25,
      })
      expect(getCanvasPreviewCurveData('out-2')?.value).toEqual([0.5, 0.7])
    } finally {
      await act(async () => root.unmount())
      host.remove()
      vi.useRealTimers()
    }
  })

  it('merges moved guide values from multiple input tracks before rerunning', async () => {
    vi.useFakeTimers()
    apiMocks.runAndPersistUserNode.mockResolvedValue(result(
      [{ curve_id: 'out-2', curve_name: 'VSH_MULTI', well_id: 'well-1', dataset_id: 'dataset-1', source_curve_id: 'curve-gr' }],
      { curves: [{ name: 'VSH_MULTI', unit: 'v/v', depth: [1000, 1001], values: [0.2, 0.8] }] },
    ))
    const workflowId = useWorkflowStore.getState().createWorkflow('Workflow')
    const workflowNodeId = useWorkflowStore.getState().addNode(workflowId, 'user_node:vsh', { x: 0, y: 0 }, {
      params: { gr_min: 10, rhob_max: 2.65 },
    })
    const initialCanvas = multiInputSyncCanvas(workflowId, workflowNodeId, 10, 2.65)
    const movedCanvas = multiInputSyncCanvas(workflowId, workflowNodeId, 14, 2.72)
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)

    try {
      await act(async () => {
        root.render(createElement(SyncHarness, { canvas: initialCanvas }))
        await flush()
      })
      await act(async () => {
        root.render(createElement(SyncHarness, { canvas: movedCanvas }))
        await flush()
      })
      await act(async () => {
        vi.advanceTimersByTime(260)
        await flush()
      })

      expect(apiMocks.runAndPersistUserNode.mock.calls.length).toBe(1)
      const call = apiMocks.runAndPersistUserNode.mock.calls[0] as [string, { params: Record<string, unknown> }]
      expect(call[1].params.gr_min).toBe(14)
      expect(call[1].params.gr_min_source).toBe('manual')
      expect(call[1].params.gr_min_manual).toBe(14)
      expect(call[1].params.rhob_max).toBe(2.72)
      expect(call[1].params.rhob_max_source).toBe('manual')
      expect(call[1].params.rhob_max_manual).toBe(2.72)
      const workflowParams = useWorkflowStore.getState().getNode(workflowId, workflowNodeId)?.config.params as Record<string, unknown>
      expect(workflowParams.gr_min).toBe(call[1].params.gr_min)
      expect(workflowParams.rhob_max).toBe(call[1].params.rhob_max)
      expect(getCanvasPreviewCurveData('out-2')?.value).toEqual([0.2, 0.8])
    } finally {
      await act(async () => root.unmount())
      host.remove()
      vi.useRealTimers()
    }
  })

  it('opens the well canvas tab even when persisting the launched canvas fails', async () => {
    ;(fetchBackendJson as unknown as { mockImplementation: (value: (url: string) => unknown) => void }).mockImplementation((url: string) => {
      if (url.startsWith('/curves?well_id=')) {
        return Promise.resolve([
          { curve_id: 'curve-sp', curve_name: 'SP', unit: 'mV', depth_from: 1000, depth_to: 1002 },
          { curve_id: 'out-1', curve_name: 'VSH_SP', unit: 'v/v', depth_from: 1000, depth_to: 1002 },
        ])
      }
      if (url.startsWith('/curve-data/out-1')) {
        return Promise.resolve({
          curve_id: 'out-1',
          curve_name: 'VSH_SP',
          unit: 'v/v',
          depth_from: 1000,
          depth_to: 1002,
          depth: [1000, 1001, 1002],
          value: [0.2, 0.3, 0.4],
          quality_flags: [0, 0, 0],
          point_count: 3,
          min_value: 0.2,
          max_value: 0.4,
          null_count: 0,
        })
      }
      if (url.startsWith('/curve-data/curve-sp')) {
        return Promise.resolve({
          curve_id: 'curve-sp',
          curve_name: 'SP',
          unit: 'mV',
          depth_from: 1000,
          depth_to: 1002,
          depth: [1000, 1001, 1002],
          value: [-40, -20, -5],
          quality_flags: [0, 0, 0],
          point_count: 3,
          min_value: -40,
          max_value: -5,
          null_count: 0,
        })
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`))
    })
    const originalSave = useCanvasStore.getState().saveCanvasesToDB
    useCanvasStore.setState({
      saveCanvasesToDB: async () => {
        throw new Error('save failed')
      },
    })
    const originalWarn = console.warn
    let warnCalls = 0
    console.warn = () => { warnCalls += 1 }

    try {
      const canvasId = await launchUserNodeWellCanvas({
        mode: 'direct',
        node: {
          ...userNodeFixture,
          name: 'VShale from SP',
          inputs: [{
            id: 'sp',
            label: 'SP',
            type: 'Curve',
            required: true,
            multiple: false,
            requirements: { dataset_types: [], measurements: ['sp'], curve_names: [] },
          }],
          params: [
            { id: 'sp_clean', label: 'SP Clean', type: 'number', default: -50, options: [], scope: 'input:sp', endpoint: 'min' },
            { id: 'sp_shale', label: 'SP Shale', type: 'number', default: -10, options: [], scope: 'input:sp', endpoint: 'max' },
          ],
        },
        result: result([{ curve_id: 'out-1', curve_name: 'VSH_SP', well_id: 'well-1', dataset_id: 'dataset-1', source_curve_id: 'curve-sp' }]),
        params: { sp_clean: -45, sp_shale: -8 },
        inputs: { sp: { curve_id: 'curve-sp', well_id: 'well-1', dataset_id: 'dataset-1' } },
        outputConfig: { target: 'parent', suffix: '', onConflict: 'overwrite' },
      })

      expect(canvasId).toBeTruthy()
      expect(useAppStore.getState().currentView).toBe('wellCanvas')
      const workspace = useWorkspaceStore.getState().workspaces[0]
      const tabset = workspace.layout.layout.children?.[0] as { children?: Array<{ id?: string; component?: string; config?: { canvasId?: string } }> } | undefined
      const tab = tabset?.children?.[0]
      expect(tab?.component).toBe('well_canvas')
      expect(tab?.config?.canvasId).toBe(canvasId)
      expect(typeof tab?.id).toBe('string')
      expect(usePlotInstanceStore.getState().instances[String(tab?.id)]?.canvasId).toBe(canvasId)

      await Promise.resolve()
      expect(warnCalls).toBe(1)
    } finally {
      console.warn = originalWarn
      useCanvasStore.setState({ saveCanvasesToDB: originalSave })
    }
  })
})

function SyncHarness({ canvas, suspended = false }: { canvas: Parameters<typeof useUserNodeWellCanvasSync>[0]; suspended?: boolean }) {
  useUserNodeWellCanvasSync(canvas, () => undefined, { suspended })
  return null
}

function syncCanvas(workflowId: string, workflowNodeId: string, value: number) {
  return {
    canvasId: 'canvas-sync',
    name: 'Sync',
    createdAt: '2026-06-05T00:00:00.000Z',
    updatedAt: '2026-06-05T00:00:00.000Z',
    masterViewport: { depthFrom: 1000, depthTo: 1002 },
    panels: [{
      panelId: 'panel-1',
      name: 'Panel 1',
      depthTrack: { width: 80 },
      viewport: { depthFrom: 1000, depthTo: 1002 },
      linkedToMaster: true,
      tracks: [{
        trackId: 'track-input',
        width: 180,
        trackType: 'curve' as const,
        curves: [{
          instanceId: 'guide-1',
          curveId: 'curve-sp',
          curveName: 'SP',
          wellId: 'well-1',
          wellName: 'CRAIGs',
          color: '#06B6D4',
          lineWidth: 1 as const,
          opacity: 0,
          scaleMin: -100,
          scaleMax: 50,
          scaleType: 'linear' as const,
          scaleReversed: false,
          visible: true,
          fill: { mode: 'reference' as const, referenceValue: value },
          meta: {
            userNodeWellCanvasGuide: {
              bindingId: 'binding-1',
              paramId: 'sp_clean',
              sourceId: 'sp_clean_source',
              manualId: 'sp_clean_manual',
            },
          },
        }],
        meta: {
          userNodeWellCanvasBinding: {
            bindingId: 'binding-1',
            mode: 'scoped',
            nodeId: 'vsh',
            params: { endpoint_overrides: { 'well-1:zone-a': { sp_clean_source: 'p5' } } },
            inputs: {},
            scope: { resolved: [] },
            outputConfig: { target: 'parent', suffix: '', onConflict: 'overwrite' },
            curveName: 'VSH_SP',
            writeEnabled: true,
            workflowId,
            workflowNodeId,
            scopedRowKey: 'well-1:zone-a',
          },
        },
      }],
    }],
  }
}

function multiInputSyncCanvas(workflowId: string, workflowNodeId: string, grMin: number, rhobMax: number) {
  const binding = {
    bindingId: 'binding-multi',
    mode: 'direct',
    nodeId: 'vsh',
    params: { gr_min: 10, rhob_max: 2.65 },
    inputs: {
      gr: { curve_id: 'curve-gr', well_id: 'well-1', dataset_id: 'dataset-1' },
      rhob: { curve_id: 'curve-rhob', well_id: 'well-1', dataset_id: 'dataset-1' },
    },
    scope: null,
    outputConfig: { target: 'parent', suffix: '', onConflict: 'overwrite' },
    curveName: 'VSH_MULTI',
    writeEnabled: true,
    workflowId,
    workflowNodeId,
    scopedRowKey: null,
    outputIndex: 0,
    outputCurveId: 'out-1',
    outputWellId: 'well-1',
    outputDatasetId: 'dataset-1',
  }
  const guideCurve = (curveId: string, curveName: string, value: number, paramId: string) => ({
    instanceId: `${curveId}-guide`,
    curveId,
    curveName,
    wellId: 'well-1',
    wellName: 'CRAIGs',
    color: '#06B6D4',
    lineWidth: 1 as const,
    opacity: 0,
    scaleMin: 0,
    scaleMax: 100,
    scaleType: 'linear' as const,
    scaleReversed: false,
    visible: true,
    fill: { mode: 'reference' as const, referenceValue: value },
    meta: {
      userNodeWellCanvasGuide: {
        bindingId: 'binding-multi',
        paramId,
        sourceId: `${paramId}_source`,
        manualId: `${paramId}_manual`,
      },
    },
  })
  return {
    canvasId: 'canvas-sync-multi',
    name: 'Sync multi',
    createdAt: '2026-06-05T00:00:00.000Z',
    updatedAt: '2026-06-05T00:00:00.000Z',
    masterViewport: { depthFrom: 1000, depthTo: 1002 },
    panels: [{
      panelId: 'panel-1',
      name: 'Panel 1',
      depthTrack: { width: 80 },
      viewport: { depthFrom: 1000, depthTo: 1002 },
      linkedToMaster: true,
      tracks: [
        {
          trackId: 'track-gr',
          width: 180,
          trackType: 'curve' as const,
          curves: [guideCurve('curve-gr', 'GR', grMin, 'gr_min')],
          meta: { userNodeWellCanvasBinding: binding },
        },
        {
          trackId: 'track-rhob',
          width: 180,
          trackType: 'curve' as const,
          curves: [guideCurve('curve-rhob', 'RHOB', rhobMax, 'rhob_max')],
          meta: { userNodeWellCanvasBinding: binding },
        },
        {
          trackId: 'track-output',
          width: 180,
          trackType: 'curve' as const,
          curves: [],
          meta: { userNodeWellCanvasOutputBinding: { bindingId: 'binding-multi' } },
        },
      ],
    }],
  }
}

const flush = async () => {
  await Promise.resolve()
  await Promise.resolve()
}

function result(
  persisted_outputs: UserNodeRunResult['persisted_outputs'],
  outputs: UserNodeRunResult['outputs'] = {},
): UserNodeRunResult {
  return {
    node_id: 'vsh',
    status: 'done',
    outputs,
    duration_ms: 1,
    validation_errors: [],
    persisted_outputs,
  }
}
