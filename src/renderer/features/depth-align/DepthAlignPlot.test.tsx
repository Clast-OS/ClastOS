// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import DepthAlignPlot from './DepthAlignPlot'
import { dropSlotForX } from './DepthAlignCanvas'
import { fetchBackendJson } from '../../lib/backendClient'
import { usePlotInstanceStore } from '../../stores/plotInstanceStore'
import { CURVE_DRAG_MIME, type CurveDragPayload } from '../../shared/types/drag'

vi.mock('../../lib/backendClient', () => ({ fetchBackendJson: vi.fn() }))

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

function mockFetch(extra?: (path: string) => unknown | undefined) {
  vi.mocked(fetchBackendJson).mockImplementation(((path: string) => {
    const handled = extra?.(path)
    if (handled !== undefined) return Promise.resolve(handled)
    if (path.startsWith('/curve-data/11111111-1111-4111-8111-111111111111')) return Promise.resolve(referenceSeries)
    if (path.startsWith('/curve-data/22222222-2222-4222-8222-222222222222')) return Promise.resolve(targetSeries)
    return Promise.resolve({})
  }) as never)
}

let documentCounter = 0

async function renderPlot(config: unknown, onConfigChange = vi.fn()) {
  documentCounter += 1
  const documentId = `depth-${documentCounter}`
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => {
    root.render(<DepthAlignPlot documentId={documentId} config={config} onConfigChange={onConfigChange} />)
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
  })
  return { host, root, onConfigChange, documentId }
}

function findButton(host: HTMLElement, text: string): HTMLButtonElement {
  const button = Array.from(host.querySelectorAll('button')).find((node) => node.textContent?.includes(text))
  if (!button) throw new Error(`Button not found: ${text}`)
  return button
}

function click(element: Element, clientY = 0) {
  element.dispatchEvent(new MouseEvent('click', { bubbles: true, clientY }))
}

it('renders reference, target, and warped overlay tracks with tie points', async () => {
  mockFetch()
  const { host, root } = await renderPlot({
    ...baseConfig,
    anchors: [{ id: 'a1', refDepth: 1050, tgtDepth: 1048 }],
  })

  expect(host.textContent).toContain('Depth Alignment')
  expect(host.textContent).toContain('REFERENCE')
  expect(host.textContent).toContain('TARGET')
  expect(host.textContent).toContain('GR_WL')
  expect(host.textContent).toContain('GR_MWD')
  expect(host.textContent).toContain('1 tie point')
  expect(host.querySelector('[data-testid="depth-align-ref-curve"]')?.getAttribute('d')).toBeTruthy()
  expect(host.querySelector('[data-testid="depth-align-target-curve"]')?.getAttribute('d')).toBeTruthy()
  expect(host.querySelector('[data-testid="depth-align-overlay-curve"]')?.getAttribute('d')).toBeTruthy()
  expect(host.querySelector('[data-testid="depth-align-handle-ref-a1"]')).toBeTruthy()
  expect(host.querySelector('[data-testid="depth-align-handle-tgt-a1"]')).toBeTruthy()
  expect(findButton(host, 'Save aligned curve').disabled).toBe(false)

  await act(async () => root.unmount())
})

it('extends the warped preview past the reference range when a tie point shifts the target deeper', async () => {
  mockFetch()
  const { host, root } = await renderPlot({
    ...baseConfig,
    anchors: [{ id: 'a1', refDepth: 1000, tgtDepth: 1020 }],
  })

  const firstY = (d: string): number => Number(d.match(/^M[\d.-]+ ([\d.-]+)/)?.[1])
  const refPath = host.querySelector('[data-testid="depth-align-ref-curve"]')?.getAttribute('d') ?? ''
  const overlayPath = host.querySelector('[data-testid="depth-align-overlay-curve"]')?.getAttribute('d') ?? ''
  // A +20 shift drags the target's top to ref 980, above the reference top:
  // the preview curve must start above the reference curve instead of being
  // cut off at 1000.
  expect(overlayPath).not.toBe('')
  expect(firstY(overlayPath)).toBeLessThan(firstY(refPath))

  await act(async () => root.unmount())
})

it('adds a tie point from a reference click followed by a target click', async () => {
  mockFetch()
  const { host, root, onConfigChange } = await renderPlot({ ...baseConfig })

  expect(findButton(host, 'Save aligned curve').disabled).toBe(true)

  await act(async () => { click(findButton(host, 'Add tie point')) })
  await act(async () => {
    // Viewport fits 1000..1100 with 2% padding (998..1102 over 372px of plot).
    click(host.querySelector('[data-testid="depth-align-track-ref"]')!, 34 + 186)
  })
  expect(host.querySelector('[data-testid="depth-align-pending"]')).toBeTruthy()

  await act(async () => {
    click(host.querySelector('[data-testid="depth-align-track-tgt"]')!, 34 + 178)
  })

  expect(onConfigChange).toHaveBeenCalled()
  const lastCall = onConfigChange.mock.calls[onConfigChange.mock.calls.length - 1]
  const lastConfig = lastCall?.[0] as { anchors: Array<{ refDepth: number; tgtDepth: number }> }
  expect(lastConfig.anchors).toHaveLength(1)
  expect(lastConfig.anchors[0].refDepth).toBeCloseTo(1050, 0)
  expect(lastConfig.anchors[0].tgtDepth).toBeCloseTo(1043, 0)
  expect(host.textContent).toContain('1 tie point')

  await act(async () => root.unmount())
})

it('saves the alignment through the backend and reports the saved curve', async () => {
  mockFetch((path) => {
    if (path === '/depth-align/save') {
      return {
        curve: {
          curve_id: 'curve-9', curve_name: 'GR_MWD_ALIGNED', unit: 'GAPI', point_count: 3,
          depth_from: 1000, depth_to: 1100, version_number: 1, dataset_id: 'dataset-9', dataset_name: 'Aligned Logs',
        },
        summary: { tie_points: 1, matched_points: 3, null_points: 0, mean_abs_shift: 2, max_abs_shift: 2 },
      }
    }
    return undefined
  })
  const { host, root } = await renderPlot({
    ...baseConfig,
    anchors: [{ id: 'a1', refDepth: 1050, tgtDepth: 1048 }],
  })

  await act(async () => {
    click(findButton(host, 'Save aligned curve'))
    await Promise.resolve()
    await Promise.resolve()
  })

  const saveCall = vi.mocked(fetchBackendJson).mock.calls.find(([path]) => path === '/depth-align/save')
  expect(saveCall).toBeTruthy()
  const body = JSON.parse(String((saveCall?.[1] as RequestInit).body))
  expect(body.reference_curve_id).toBe('11111111-1111-4111-8111-111111111111')
  expect(body.target_curve_id).toBe('22222222-2222-4222-8222-222222222222')
  expect(body.anchors).toEqual([{ ref_depth: 1050, tgt_depth: 1048 }])
  expect(body.output.on_conflict).toBe('overwrite')
  expect(host.textContent).toContain('Saved GR_MWD_ALIGNED')

  await act(async () => root.unmount())
})

it('surfaces backend errors in plain language', async () => {
  mockFetch((path) => {
    if (path === '/depth-align/save') throw new Error('Tie points must have strictly increasing target depths.')
    return undefined
  })
  const { host, root } = await renderPlot({
    ...baseConfig,
    anchors: [{ id: 'a1', refDepth: 1050, tgtDepth: 1048 }],
  })

  await act(async () => {
    click(findButton(host, 'Save aligned curve'))
    await Promise.resolve()
    await Promise.resolve()
  })

  expect(host.textContent).toContain('strictly increasing target depths')

  await act(async () => root.unmount())
})

it('fails fast with a clear message when a curve reference is not a valid id', async () => {
  mockFetch()
  const { host, root } = await renderPlot({
    wellId: null,
    wellName: null,
    reference: { curveId: 'GR', curveName: 'GR', unit: 'GAPI', wellId: 'well-1', wellName: 'WP-1' },
    target: null,
    anchors: [],
  })

  expect(host.textContent).toContain('Curve reference "GR" is no longer valid — re-pick the curve.')
  const fetchCalls = vi.mocked(fetchBackendJson).mock.calls.map(([path]) => String(path))
  expect(fetchCalls.some((path) => path.includes('GR'))).toBe(false)

  await act(async () => root.unmount())
})

function dragPayload(overrides: Partial<CurveDragPayload> = {}): CurveDragPayload {
  return { curveId: '33333333-3333-4333-8333-333333333333', curveName: 'GR_MWD', unit: 'GAPI', wellId: 'well-1', wellName: 'WP-1', ...overrides }
}

function fireCurveDrag(element: Element, type: 'dragover' | 'dragleave' | 'drop', payload: CurveDragPayload | null, clientX = 0) {
  const dataTransfer = {
    types: payload ? [CURVE_DRAG_MIME] : [],
    getData: (mime: string) => (payload && mime === CURVE_DRAG_MIME ? JSON.stringify(payload) : ''),
    dropEffect: 'none',
    setData: () => {},
  }
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.assign(event, { dataTransfer, clientX, relatedTarget: null })
  element.dispatchEvent(event)
}

function droppedSeries(curveId: string, curveName: string) {
  return {
    curve_id: curveId, curve_name: curveName, unit: 'GAPI',
    depth: [1000, 1050, 1100], value: [10, 50, 90],
    depth_from: 1000, depth_to: 1100, point_count: 3, sampled: false,
  }
}

it('maps a drop position to the curve slot it should fill', () => {
  expect(dropSlotForX(150, false, false)).toBe('reference') // REFERENCE column
  expect(dropSlotForX(400, true, false)).toBe('target') // TARGET column
  expect(dropSlotForX(600, true, false)).toBe('target') // overlay → first empty slot
  expect(dropSlotForX(-1, false, true)).toBe('reference')
  expect(dropSlotForX(-1, true, true)).toBeNull()
  expect(dropSlotForX(150, true, true)).toBe('reference') // explicit column wins even when full
})

it('fills the reference and the target from explorer drags', async () => {
  mockFetch((path) => {
    if (path.startsWith('/curve-data/99999999-9999-4999-8999-999999999999')) return droppedSeries('99999999-9999-4999-8999-999999999999', 'GR_WL')
    if (path.startsWith('/curve-data/88888888-8888-4888-8888-888888888888')) return droppedSeries('88888888-8888-4888-8888-888888888888', 'GR_MWD')
    return undefined
  })
  const onConfigChange = vi.fn()
  const { host, root, documentId } = await renderPlot(
    { wellId: null, wellName: null, reference: null, target: null, anchors: [] },
    onConfigChange,
  )

  await act(async () => {
    fireCurveDrag(host.querySelector('[data-testid="depth-align-drop-zone"]')!, 'drop', dragPayload({ curveId: '99999999-9999-4999-8999-999999999999', curveName: 'GR_WL' }), 150)
  })
  const firstConfig = onConfigChange.mock.calls[onConfigChange.mock.calls.length - 1]?.[0] as {
    reference: { curveId: string }; target: unknown; wellId: string
  }
  expect(firstConfig.reference.curveId).toBe('99999999-9999-4999-8999-999999999999')
  expect(firstConfig.target).toBeNull()
  expect(firstConfig.wellId).toBe('well-1')

  // Mirror the embedder: apply the new config to the plot instance, then
  // drop the matching target curve.
  await act(async () => {
    const store = usePlotInstanceStore.getState()
    if (!store.getInstance(documentId)) store.initInstance(documentId, 'depth_align', firstConfig)
    store.updateInstance(documentId, { config: firstConfig })
    root.render(<DepthAlignPlot documentId={documentId} config={firstConfig} onConfigChange={onConfigChange} />)
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
  })
  await act(async () => {
    fireCurveDrag(host.querySelector('[data-testid="depth-align-drop-zone"]')!, 'drop', dragPayload({ curveId: '88888888-8888-4888-8888-888888888888', curveName: 'GR_MWD' }), 400)
  })
  const secondConfig = onConfigChange.mock.calls[onConfigChange.mock.calls.length - 1]?.[0] as {
    reference: { curveId: string }; target: { curveId: string }
  }
  expect(secondConfig.reference.curveId).toBe('99999999-9999-4999-8999-999999999999')
  expect(secondConfig.target.curveId).toBe('88888888-8888-4888-8888-888888888888')

  await act(async () => root.unmount())
})

it('keeps the pair on one well: another well replaces it and clears the counterpart', async () => {
  mockFetch()
  const { host, root, onConfigChange } = await renderPlot({ ...baseConfig })

  await act(async () => {
    fireCurveDrag(
      host.querySelector('[data-testid="depth-align-drop-zone"]')!,
      'drop',
      dragPayload({ curveId: '77777777-7777-4777-8777-777777777777', curveName: 'GR_WL', wellId: 'well-2', wellName: 'WP-2' }),
      150,
    )
  })

  const next = onConfigChange.mock.calls[onConfigChange.mock.calls.length - 1]?.[0] as {
    reference: { curveId: string; wellId: string }; target: unknown; wellId: string
  }
  expect(next.reference).toMatchObject({ curveId: '77777777-7777-4777-8777-777777777777', wellId: 'well-2' })
  expect(next.target).toBeNull()
  expect(next.wellId).toBe('well-2')
  expect(host.textContent).toContain('both curves must belong to the same well')
  expect(host.textContent).toContain('WP-2')

  await act(async () => root.unmount())
})

it('highlights the track a curve drag will land on', async () => {
  mockFetch()
  const { host, root } = await renderPlot({ ...baseConfig })
  const zone = host.querySelector('[data-testid="depth-align-drop-zone"]') as HTMLElement

  await act(async () => { fireCurveDrag(zone, 'dragover', dragPayload(), 150) })
  expect(zone.className).toContain('ring-2')
  expect(host.textContent).toContain('Drop to replace REFERENCE')

  await act(async () => { fireCurveDrag(zone, 'dragover', dragPayload(), 400) })
  expect(host.textContent).toContain('Drop to replace TARGET')

  await act(async () => { fireCurveDrag(zone, 'dragleave', dragPayload(), 400) })
  expect(zone.className).not.toContain('ring-2')
  expect(host.textContent).not.toContain('Drop to replace')

  await act(async () => { fireCurveDrag(zone, 'dragover', null, 400) })
  expect(host.textContent).not.toContain('Drop to replace')

  await act(async () => root.unmount())
})

it('ignores drops outside the tracks when both curves are set', async () => {
  mockFetch()
  const { host, root, onConfigChange } = await renderPlot({ ...baseConfig })

  await act(async () => {
    fireCurveDrag(host.querySelector('[data-testid="depth-align-drop-zone"]')!, 'drop', dragPayload(), 600)
  })

  expect(onConfigChange).not.toHaveBeenCalled()
  expect(host.textContent).toContain('choose which curve to replace')

  await act(async () => root.unmount())
})

it('applies review suggestions with unique anchor ids even when the backend repeats one', async () => {
  mockFetch((path) => {
    if (path === '/depth-align/review') {
      return {
        suggestions: [
          { action: 'add', anchor_id: 'auto-1', depth_ref: 1010, depth_target: 1012, score_before: 0, score_after: 1, confidence: 0.9, rationale: 'poor match', source: 'numeric' },
          // Same id twice: the second add must get a fresh id (React keys,
          // selection, and drag all match anchors by id).
          { action: 'add', anchor_id: 'auto-1', depth_ref: 1020, depth_target: 1018, score_before: 0, score_after: 0.8, confidence: 0.8, rationale: 'poor match', source: 'numeric' },
        ],
      }
    }
    return undefined
  })
  const { host, root, onConfigChange } = await renderPlot({
    ...baseConfig,
    anchors: [{ id: 'a1', refDepth: 1050, tgtDepth: 1048 }],
  })

  await act(async () => {
    click(findButton(host, 'Review anchors'))
    await new Promise((resolve) => setTimeout(resolve, 0))
    await Promise.resolve()
    await Promise.resolve()
  })

  const lastConfig = onConfigChange.mock.calls[onConfigChange.mock.calls.length - 1]?.[0] as {
    anchors: Array<{ id: string; refDepth: number; tgtDepth: number }>
  }
  expect(lastConfig.anchors).toHaveLength(3)
  const ids = lastConfig.anchors.map((anchor) => anchor.id)
  expect(new Set(ids).size).toBe(3)
  // The first add keeps the suggested id; the repeated one got a fresh id.
  expect(ids).toContain('a1')
  expect(ids.filter((id) => id === 'auto-1')).toHaveLength(1)
  expect(host.textContent).toContain('Review applied. Anchors updated.')

  const refHandleIds = Array.from(host.querySelectorAll('[data-testid^="depth-align-handle-ref-"]'))
    .map((node) => node.getAttribute('data-testid'))
  expect(new Set(refHandleIds).size).toBe(3)

  await act(async () => root.unmount())
})

it('renders unique handles when the saved config contains duplicate anchor ids', async () => {
  mockFetch()
  const { host, root } = await renderPlot({
    ...baseConfig,
    anchors: [
      { id: 'auto-3', refDepth: 1010, tgtDepth: 1012 },
      { id: 'auto-3', refDepth: 1020, tgtDepth: 1018 },
    ],
  })

  expect(host.textContent).toContain('2 tie points')
  const refHandleIds = Array.from(host.querySelectorAll('[data-testid^="depth-align-handle-ref-"]'))
    .map((node) => node.getAttribute('data-testid'))
  expect(refHandleIds).toHaveLength(2)
  expect(new Set(refHandleIds).size).toBe(2)

  await act(async () => root.unmount())
})
