import { describe, expect, it, vi } from 'vitest'
import type { CanvasState } from './canvasStore.types'
import { initStoreRefs, lastPersistedSnapshots, markDirty, persistCanvasDocument, persistedCanvasIds, saveInFlight } from './canvasPersistence'

const canvas = (name: string) => ({ canvasId: 'canvas-1', name, panels: [], masterViewport: { depthFrom: 0, depthTo: 1000 }, createdAt: '2026-04-24T00:00:00.000Z', updatedAt: '2026-04-24T00:00:00.000Z' })
const responseBody = (name: string) => JSON.stringify({
  canvas_id: 'canvas-1',
  name,
  canvas_json: canvas(name),
})

describe('canvasPersistence', () => {
  it('posts first for an unsaved canvas', async () => {
    const originalWindow = globalThis.window
    const originalFetch = globalThis.fetch
    const urls: string[] = []
    let state = { canvases: [canvas('Well Canvas 1')], saveStatusByCanvasId: {}, isDirty: { 'canvas-1': true } } as unknown as CanvasState
    const set = (partial: Partial<CanvasState> | ((s: CanvasState) => Partial<CanvasState>)) => { state = { ...state, ...(typeof partial === 'function' ? partial(state) : partial) } }
    const get = () => state
    persistedCanvasIds.clear(); lastPersistedSnapshots.clear(); saveInFlight.clear(); initStoreRefs(set, get)
    Object.defineProperty(globalThis, 'window', { value: { electronAPI: { getBackendPort: async () => 57821 } }, configurable: true })
    globalThis.fetch = (async (input: RequestInfo | URL) => { urls.push(String(input)); return new Response(responseBody('Well Canvas 1'), { status: 200 }) }) as typeof fetch
    try {
      await persistCanvasDocument('canvas-1', get)
      expect(urls).toEqual(['http://127.0.0.1:57821/canvases'])
      expect(persistedCanvasIds.has('canvas-1')).toBe(true)
    } finally {
      Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true })
      globalThis.fetch = originalFetch
    }
  })

  it('retries when the canvas changes during a save', async () => {
    const originalWindow = globalThis.window
    const originalFetch = globalThis.fetch
    const urls: string[] = []
    let count = 0
    let state = { canvases: [canvas('Well Canvas 1')], saveStatusByCanvasId: {}, isDirty: { 'canvas-1': true } } as unknown as CanvasState
    const set = (partial: Partial<CanvasState> | ((s: CanvasState) => Partial<CanvasState>)) => { state = { ...state, ...(typeof partial === 'function' ? partial(state) : partial) } }
    const get = () => state
    persistedCanvasIds.clear(); persistedCanvasIds.add('canvas-1'); lastPersistedSnapshots.clear(); saveInFlight.clear(); initStoreRefs(set, get)
    Object.defineProperty(globalThis, 'window', { value: { electronAPI: { getBackendPort: async () => 57821 } }, configurable: true })
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      urls.push(String(input)); count += 1
      if (count === 1) state = { ...state, canvases: [canvas('Well Canvas 2')] } as CanvasState
      return new Response(responseBody(state.canvases[0].name), { status: 200 })
    }) as typeof fetch
    try {
      await persistCanvasDocument('canvas-1', get)
      expect(urls).toEqual(['http://127.0.0.1:57821/canvases/canvas-1'])
      expect(lastPersistedSnapshots.get('canvas-1')).toContain('Well Canvas 2')
    } finally {
      Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true })
      globalThis.fetch = originalFetch
    }
  })

  it('can persist a silent canvas retarget without surfacing saving state', async () => {
    vi.useFakeTimers()
    const originalWindow = globalThis.window
    const originalFetch = globalThis.fetch
    const urls: string[] = []
    let state = { canvases: [canvas('Well Canvas 1')], saveStatusByCanvasId: {}, isDirty: {} } as unknown as CanvasState
    const set = (partial: Partial<CanvasState> | ((s: CanvasState) => Partial<CanvasState>)) => { state = { ...state, ...(typeof partial === 'function' ? partial(state) : partial) } }
    const get = () => state
    persistedCanvasIds.clear(); persistedCanvasIds.add('canvas-1'); lastPersistedSnapshots.clear(); saveInFlight.clear(); initStoreRefs(set, get)
    Object.defineProperty(globalThis, 'window', { value: { electronAPI: { getBackendPort: async () => 57821 } }, configurable: true })
    globalThis.fetch = (async (input: RequestInfo | URL) => { urls.push(String(input)); return new Response(responseBody('Well Canvas 2'), { status: 200 }) }) as typeof fetch
    try {
      state = { ...state, canvases: [canvas('Well Canvas 2')] } as CanvasState
      markDirty('canvas-1', { silent: true })
      await persistCanvasDocument('canvas-1', get)
      expect(state.saveStatusByCanvasId['canvas-1'] ?? null).toBe(null)
      expect(urls).toEqual(['http://127.0.0.1:57821/canvases/canvas-1'])
    } finally {
      vi.useRealTimers()
      Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true })
      globalThis.fetch = originalFetch
    }
  })
})
