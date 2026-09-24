// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import DataCoveragePlot from './DataCoveragePlot'
import { fetchBackendJson } from '../../lib/backendClient'
import { formationTopsApi } from '../../lib/formationTopsApi'

vi.mock('../../lib/backendClient', () => ({ fetchBackendJson: vi.fn() }))
vi.mock('../../lib/formationTopsApi', () => ({ formationTopsApi: { getFormationTops: vi.fn() } }))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

afterEach(() => {
  document.body.innerHTML = ''
  vi.clearAllMocks()
})

it('renders vertical curve coverage and formation tops for one well', async () => {
  vi.mocked(fetchBackendJson).mockResolvedValue({
    wells: [{ well_id: 'well-1', well_name: 'Well 1', curve_count: 2, depth_from: 1000, depth_to: 1100, families: [
      { family: 'gamma_ray', curves: 1, depth_from: 1000, depth_to: 1100, valid: 95, total: 100, pct_valid: 95 },
      { family: 'resistivity', curves: 1, depth_from: 1010, depth_to: 1100, valid: 80, total: 100, pct_valid: 80 },
    ], datasets: [{ dataset_id: 'dataset-1', dataset_name: 'Raw Logs', dataset_type: 'log', depth_from: 900, depth_to: 1200 }] }],
    curves: [
      { curve_name: 'GAMMA', family: 'gamma_ray', unit: 'gAPI', depth_from: 1000, depth_to: 1100, point_count: 100, valid: 95, total: 100, pct_valid: 95, valid_intervals: [[1000, 1050], [1075, 1100]], dataset_name: 'Raw Logs', source_file: 'well.las', file_type: 'las' },
      { curve_name: 'RD', family: 'resistivity', unit: 'ohm.m', depth_from: 1010, depth_to: 1100, point_count: 100, valid: 80, total: 100, pct_valid: 80, valid_intervals: [[1010, 1040], [1060, 1100]] },
    ],
  })
  vi.mocked(formationTopsApi.getFormationTops).mockResolvedValue({ formation_tops: [{ depth: 1020, formation_name: 'Hugin Fm' }] })

  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => {
    root.render(<DataCoveragePlot documentId="coverage-1" config={{ wellId: 'well-1', wellName: 'Well 1', colorMode: 'coverage' }} onConfigChange={() => {}} />)
    await Promise.resolve()
    await Promise.resolve()
  })

  expect(host.textContent).toContain('Data Coverage')
  expect(host.textContent).toContain('Well 1')
  expect(host.textContent).toContain('GAMM')
  expect(host.textContent).toContain('RD')
  expect(host.innerHTML).toContain('Data coverage for Well 1')
  expect(host.textContent).toContain('1.2k')
  expect(host.textContent).toContain('900')
  const svgText = Array.from(host.querySelectorAll('svg text')).map((node) => node.textContent)
  expect(svgText.some((label) => label?.startsWith('GAMM'))).toBe(true)
  expect(svgText).not.toContain('GAMMA')
  expect(svgText.indexOf('900')).toBeLessThan(svgText.indexOf('1.2k'))
  const barFills = Array.from(host.querySelectorAll('svg rect')).filter((node) => node.getAttribute('x') === '3').map((node) => node.getAttribute('fill'))
  expect(barFills).toEqual(expect.arrayContaining(['#22C55E', '#84CC16']))
  expect(vi.mocked(fetchBackendJson)).toHaveBeenCalledWith('/project/coverage?well_id=well-1', expect.anything())
  expect(vi.mocked(formationTopsApi.getFormationTops)).toHaveBeenCalledWith('well-1', expect.anything())
  await act(async () => root.unmount())
})

it('renders multiple selected wells side by side in one coverage pane', async () => {
  vi.mocked(fetchBackendJson).mockResolvedValue({
    wells: [{ well_id: 'well-1', well_name: 'Well 1', curve_count: 0, depth_from: null, depth_to: null, families: [], datasets: [] }],
  })
  vi.mocked(formationTopsApi.getFormationTops).mockResolvedValue({ formation_tops: [] })
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => {
    root.render(<DataCoveragePlot documentId="coverage-multi" config={{ wellIds: ['well-1', 'well-2'], wellNames: ['Well 1', 'Well 2'], colorMode: 'randomized' }} onConfigChange={() => {}} />)
    await Promise.resolve()
    await Promise.resolve()
  })
  expect(host.textContent).toContain('2 wells')
  expect(host.textContent).toContain('side-by-side comparison')
  expect(host.querySelectorAll('svg[role="img"]')).toHaveLength(2)
  await act(async () => root.unmount())
})

it('uses the same randomized color for the same curve name across wells', async () => {
  const curve = (name: string) => ({ curve_name: name, family: name, unit: null, depth_from: 1000, depth_to: 1100, point_count: 100, valid: 100, total: 100, pct_valid: 100, valid_intervals: [[1000, 1100]] as Array<[number, number]> })
  vi.mocked(fetchBackendJson).mockImplementation(async (url) => {
    const second = String(url).includes('well-2')
    return {
      wells: [{ well_id: second ? 'well-2' : 'well-1', well_name: second ? 'Well 2' : 'Well 1', curve_count: 2, depth_from: 1000, depth_to: 1100, families: [], datasets: [] }],
      curves: second ? [curve('RD'), curve('GAMMA')] : [curve('GAMMA'), curve('RD')],
    }
  })
  vi.mocked(formationTopsApi.getFormationTops).mockResolvedValue({ formation_tops: [] })
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => {
    root.render(<DataCoveragePlot documentId="coverage-colors" config={{ wellIds: ['well-1', 'well-2'], wellNames: ['Well 1', 'Well 2'], colorMode: 'randomized' }} onConfigChange={() => {}} />)
    await Promise.resolve()
    await Promise.resolve()
  })
  const panels = Array.from(host.querySelectorAll('svg[role="img"]'))
  const firstGamma = panels[0]?.querySelector('rect[fill][title^="Well 1 · GAMMA"]')
  const secondGamma = panels[1]?.querySelector('rect[fill][title^="Well 2 · GAMMA"]')
  expect(firstGamma?.getAttribute('fill')).toBe(secondGamma?.getAttribute('fill'))
  await act(async () => root.unmount())
})

it('renders coverage even when formation tops are unavailable', async () => {
  vi.mocked(fetchBackendJson).mockResolvedValue({
    wells: [{ well_id: 'well-1', well_name: 'Well 1', curve_count: 0, depth_from: null, depth_to: null, families: [], datasets: [] }],
  })
  vi.mocked(formationTopsApi.getFormationTops).mockRejectedValue(new Error('tops unavailable'))
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => {
    root.render(<DataCoveragePlot documentId="coverage-2" config={{ wellId: 'well-1', wellName: 'Well 1' }} onConfigChange={() => {}} />)
    await Promise.resolve()
    await Promise.resolve()
  })
  expect(host.textContent).toContain('Data Coverage')
  expect(host.textContent).not.toContain('Loading')
  await act(async () => root.unmount())
})
