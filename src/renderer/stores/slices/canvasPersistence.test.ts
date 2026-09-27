import { describe, expect, it, vi } from 'vitest'
import type { CanvasState } from './canvasStore.types'
import { useProjectStore } from '../../shared/stores/projectStore'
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

  it('stops after one attempt when the backend has no project open', async () => {
    const originalWindow = globalThis.window
    const originalFetch = globalThis.fetch
    let calls = 0
    let state = { canvases: [canvas('Well Canvas 1')], saveStatusByCanvasId: {}, isDirty: { 'canvas-1': true } } as unknown as CanvasState
    const set = (partial: Partial<CanvasState> | ((s: CanvasState) => Partial<CanvasState>)) => { state = { ...state, ...(typeof partial === 'function' ? partial(state) : partial) } }
    const get = () => state
    persistedCanvasIds.clear(); persistedCanvasIds.add('canvas-1'); lastPersistedSnapshots.clear(); saveInFlight.clear(); initStoreRefs(set, get)
    useProjectStore.setState({ currentProjectPath: null })
    Object.defineProperty(globalThis, 'window', { value: { electronAPI: { getBackendPort: async () => 57821 } }, configurable: true })
    globalThis.fetch = (async () => { calls += 1; return new Response(JSON.stringify({ detail: 'No project is open.' }), { status: 400 }) }) as typeof fetch
    try {
      await persistCanvasDocument('canvas-1', get)
      // Let any fire-and-forget retry chain settle: pre-fix it keeps PUT-ing here.
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(calls).toBe(1)
      expect(state.isDirty['canvas-1']).toBe(true)
      expect(state.saveStatusByCanvasId['canvas-1'] ?? null).toBe(null)
    } finally {
      Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true })
      globalThis.fetch = originalFetch
    }
  })

  it('re-opens the remembered project once and retries the save', async () => {
    const originalWindow = globalThis.window
    const originalFetch = globalThis.fetch
    let puts = 0
    let opens = 0
    let state = { canvases: [canvas('Well Canvas 1')], saveStatusByCanvasId: {}, isDirty: { 'canvas-1': true } } as unknown as CanvasState
    const set = (partial: Partial<CanvasState> | ((s: CanvasState) => Partial<CanvasState>)) => { state = { ...state, ...(typeof partial === 'function' ? partial(state) : partial) } }
    const get = () => state
    persistedCanvasIds.clear(); persistedCanvasIds.add('canvas-1'); lastPersistedSnapshots.clear(); saveInFlight.clear(); initStoreRefs(set, get)
    useProjectStore.setState({ currentProjectPath: '/tmp/demo.duckdb' })
    Object.defineProperty(globalThis, 'window', { value: { electronAPI: { getBackendPort: async () => 57821 } }, configurable: true })
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/projects/open')) {
        opens += 1
        return new Response(JSON.stringify({ project: { project_id: 'p1', name: 'Demo', coordinate_system: 'EPSG:4326', unit_system: 'm' } }), { status: 200 })
      }
      if (url.endsWith('/projects/wells')) {
        return new Response(JSON.stringify({ wells: [], workflows: [], project_id: 'p1' }), { status: 200 })
      }
      if (init?.method === 'PUT') {
        puts += 1
        if (puts === 1) return new Response(JSON.stringify({ detail: 'No project is open.' }), { status: 400 })
        return new Response(responseBody('Well Canvas 1'), { status: 200 })
      }
      return new Response('{}', { status: 200 })
    }) as typeof fetch
    try {
      await persistCanvasDocument('canvas-1', get)
      expect(opens).toBe(1)
      expect(puts).toBe(2)
      expect(state.isDirty['canvas-1']).toBe(false)
    } finally {
      useProjectStore.getState().setActiveProject(null)
      Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true })
      globalThis.fetch = originalFetch
    }
  })
})
