// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { fetchBackendJson } from '../../lib/backendClient'

const hooks = vi.hoisted(() => ({
  runAutoDTW: vi.fn(() => []),
  runOptimizedDTW: vi.fn(),
}))

vi.mock('./dtwBridge', () => hooks)
vi.mock('../../lib/backendClient', () => ({ fetchBackendJson: vi.fn() }))

import DepthAlignPlot from './DepthAlignPlot'
import type { OptimizeDtwResult } from './dtwBridge'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

afterEach(() => {
  document.body.innerHTML = ''
  vi.clearAllMocks()
})

const referenceSeries = {
  curve_id: '11111111-1111-4111-8111-111111111111', curve_name: 'GR_WL', unit: 'GAPI',
  depth: [1000, 1050, 1100], value: [10, 50, 90],
  depth_from: 1000, depth_to: 1100, point_count: 3, sampled: false,
}

const targetSeries = {
  curve_id: '22222222-2222-4222-8222-222222222222', curve_name: 'GR_MWD', unit: 'GAPI',
  depth: [1000, 1050, 1100], value: [12, 48, 92],
  depth_from: 1000, depth_to: 1100, point_count: 3, sampled: false,
}

const baseConfig = {
  wellId: 'well-1',
  wellName: 'WP-1',
  reference: { curveId: '11111111-1111-4111-8111-111111111111', curveName: 'GR_WL', unit: 'GAPI', wellId: 'well-1', wellName: 'WP-1' },
  target: { curveId: '22222222-2222-4222-8222-222222222222', curveName: 'GR_MWD', unit: 'GAPI', wellId: 'well-1', wellName: 'WP-1' },
  anchors: [] as Array<{ id: string; refDepth: number; tgtDepth: number }>,
}

vi.mocked(fetchBackendJson).mockImplementation((async (path: string) => {
  if (path.startsWith('/curve-data/11111111')) return referenceSeries
  if (path.startsWith('/curve-data/22222222')) return targetSeries
  return {}
}) as never)

let documentCounter = 0

async function renderPlot(config: unknown, onConfigChange = vi.fn()) {
  documentCounter += 1
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => {
    root.render(<DepthAlignPlot documentId={`depth-opt-${documentCounter}`} config={config} onConfigChange={onConfigChange} />)
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
  })
  return { host, root, onConfigChange }
}

function findButton(host: HTMLElement, text: string): HTMLButtonElement {
  const button = Array.from(host.querySelectorAll('button')).find((node) => node.textContent?.includes(text))
  if (!button) throw new Error(`Button not found: ${text}`)
  return button
}

function click(element: Element) {
  element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
}

const fakeResult: OptimizeDtwResult = {
  anchors: [
    { refDepth: 1040, tgtDepth: 1055 },
    { refDepth: 1080, tgtDepth: 1098 },
  ],
  intervals: [
    { coreFrom: 1000, coreTo: 1050, settings: { refProminence: 0.2, refSpacing: 6, tgtProminence: 0.2, tgtSpacing: 6, windowSize: 20, maxShift: 100, maxStretch: 2, minShift: 1 }, score: 0.61 },
    { coreFrom: 1050, coreTo: 1100, settings: { refProminence: 0.1, refSpacing: 6, tgtProminence: 0.1, tgtSpacing: 6, windowSize: 20, maxShift: 100, maxStretch: 2, minShift: 1 }, score: 0.83 },
  ],
  baselineScore: 0.41,
  optimizedScore: 0.73,
}

it('Optimized-DTW applies the per-interval tie points and reports the comparison against the original AUTO-DTW', async () => {
  hooks.runOptimizedDTW.mockResolvedValue(fakeResult)
  const { host, root, onConfigChange } = await renderPlot({ ...baseConfig })

  expect(findButton(host, 'Optimized-DTW').disabled).toBe(false)
  await act(async () => {
    click(findButton(host, 'Optimized-DTW'))
    await new Promise((resolve) => setTimeout(resolve, 0))
    await Promise.resolve()
    await Promise.resolve()
  })

  expect(hooks.runOptimizedDTW).toHaveBeenCalledTimes(1)
  const lastConfig = onConfigChange.mock.calls[onConfigChange.mock.calls.length - 1]?.[0] as {
    anchors: Array<{ id: string; refDepth: number; tgtDepth: number }>
  }
  expect(lastConfig.anchors).toHaveLength(2)
  expect(new Set(lastConfig.anchors.map((anchor) => anchor.id)).size).toBe(2)
  expect(lastConfig.anchors[0].refDepth).toBe(1040)
  expect(lastConfig.anchors[0].tgtDepth).toBe(1055)
  expect(host.textContent).toContain('2 tie points')
  expect(host.textContent).toContain('tuned per interval')
  expect(host.textContent).toContain('score 0.41 → 0.73')

  await act(async () => root.unmount())
})

it('surfaces an optimizer failure in plain English', async () => {
  hooks.runOptimizedDTW.mockRejectedValue(new Error('Optimized-DTW found no usable tie points on this interval partition. Widen the optimize ranges or lower the interval size.'))
  const { host, root } = await renderPlot({ ...baseConfig })

  await act(async () => {
    click(findButton(host, 'Optimized-DTW'))
    await new Promise((resolve) => setTimeout(resolve, 0))
    await Promise.resolve()
    await Promise.resolve()
  })

  expect(host.textContent).toContain('Optimized-DTW found no usable tie points')

  await act(async () => root.unmount())
})

it('blocks AUTO-DTW while Optimized-DTW is still running', async () => {
  let finish: (result: OptimizeDtwResult) => void = () => undefined
  hooks.runOptimizedDTW.mockImplementation(() => new Promise((resolve) => { finish = resolve }))
  const { host, root } = await renderPlot({ ...baseConfig })

  await act(async () => {
    click(findButton(host, 'Optimized-DTW'))
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  expect(findButton(host, 'AUTO-DTW').disabled).toBe(true)

  await act(async () => {
    finish(fakeResult)
    await new Promise((resolve) => setTimeout(resolve, 0))
    await Promise.resolve()
  })
  expect(findButton(host, 'AUTO-DTW').disabled).toBe(false)

  await act(async () => root.unmount())
})
