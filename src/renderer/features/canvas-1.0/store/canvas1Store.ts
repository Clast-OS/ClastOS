import { create, type StoreApi } from 'zustand';
import { useShallow } from 'zustand/react/shallow';

import { deleteCanvasRecord, fetchCurveData, fetchWellAutoLayout, fetchWellCurves, fetchWellDepthRange, listCanvases, saveCanvasRecord } from '../api';
import { buildAutoLayoutCanvas } from '../render/builder';
import type { Canvas1Viewport, CanvasDocument, CurveData, CurveOnTrack, Panel, Track } from '../types';

export type Canvas1Status = 'idle' | 'loading' | 'error';

export interface Canvas1SelectionState {
  trackId: string | null;
  curveInstanceId: string | null;
  shading: boolean;
}

interface Canvas1State {
  documents: CanvasDocument[];
  names: Record<string, string>;
  activeCanvasId: string | null;
  curveData: ReadonlyMap<string, CurveData>;
  viewport: Canvas1Viewport | null;
  selection: Canvas1SelectionState;
  crosshairEnabled: boolean;
  missingCurveIds: string[];
  saveStatus: Record<string, 'saving' | 'saved' | null>;
  dirty: Record<string, boolean>;
  status: Canvas1Status;
  error: string | null;

  loadList: () => Promise<void>;
  openCanvas: (canvasId: string) => Promise<void>;
  openOrBuildForWell: (wellId: string, wellName: string) => Promise<void>;
  createCanvas: (name: string) => void;
  addDocument: (doc: CanvasDocument, name: string) => Promise<void>;
  reloadCurveData: () => Promise<void>;
  deleteCanvas: (canvasId: string) => Promise<void>;
  renameCanvas: (canvasId: string, name: string) => void;
  setViewport: (viewport: Canvas1Viewport) => void;
  setCrosshairEnabled: (enabled: boolean) => void;
  selectTrack: (trackId: string | null) => void;
  selectCurve: (instanceId: string | null, shading?: boolean) => void;
  addTrack: (trackType?: Track['trackType']) => void;
  removeTrack: (trackId: string) => void;
  moveTrack: (trackId: string, direction: -1 | 1) => void;
  resizeTrack: (trackId: string, width: number) => void;
  updateTrack: (trackId: string, patch: Partial<Track>) => void;
  addCurve: (trackId: string, curve: Omit<CurveOnTrack, 'instanceId'>) => void;
  removeCurve: (instanceId: string) => void;
  updateCurve: (instanceId: string, patch: Partial<CurveOnTrack>) => void;
  reorderCurve: (instanceId: string, direction: -1 | 1) => void;
  setWellSeparatorWidth: (width: number) => void;
  saveNow: () => void;
  reset: () => void;
}

const INITIAL_VIEWPORT: Canvas1Viewport = { depthFrom: 0, depthTo: 1000 };
const SAVE_DEBOUNCE_MS = 2000;

function toCurveData(res: {
  curve_id: string;
  curve_name: string;
  unit: string;
  depth_from: number;
  depth_to: number;
  depth: number[];
  value: (number | null)[];
  quality_flags: number[];
  min_value: number | null;
  max_value: number | null;
  null_count: number;
  point_count: number;
}): CurveData {
  return {
    curveId: res.curve_id,
    curveName: res.curve_name,
    unit: res.unit,
    depthFrom: res.depth_from,
    depthTo: res.depth_to,
    depth: res.depth,
    value: res.value,
    qualityFlags: res.quality_flags,
    minValue: res.min_value,
    maxValue: res.max_value,
    nullCount: res.null_count,
    pointCount: res.point_count,
  };
}

function newId(): string {
  return crypto.randomUUID();
}

function collectCurveIds(doc: CanvasDocument): string[] {
  const ids = new Set<string>();
  for (const panel of doc.panels ?? []) {
    for (const track of panel.tracks ?? []) {
      for (const curve of track.curves ?? []) {
        if (curve.curveId) ids.add(curve.curveId);
      }
    }
  }
  return [...ids];
}

/**
 * Filter curve ids down to those that still exist in the well catalogs
 * (legacy loadCanvasCurves behavior). Prevents blind /curve-data requests
 * for deleted curves from surfacing raw 404s in the console. Returns the
 * valid ids plus the ids that no longer exist anywhere.
 */
async function filterKnownCurveIds(
  curveIds: string[],
  wellIds: ReadonlySet<string>,
): Promise<{ known: Set<string>; missing: string[] }> {
  if (curveIds.length === 0) return { known: new Set(), missing: [] };
  const catalogs = await Promise.allSettled(
    [...wellIds].map((wellId) => fetchWellCurves(wellId)),
  );
  const known = new Set<string>();
  for (const result of catalogs) {
    if (result.status !== 'fulfilled') continue;
    for (const curve of result.value) known.add(curve.curve_id);
  }
  const knownIds = curveIds.filter((id) => known.has(id));
  const missing = curveIds.filter((id) => !known.has(id));
  return { known: new Set(knownIds), missing };
}

/** Well ids referenced by a document's curves, for catalog lookups. */
function collectWellIds(doc: CanvasDocument): Set<string> {
  const wellIds = new Set<string>();
  for (const panel of doc.panels ?? []) {
    for (const track of panel.tracks ?? []) {
      for (const curve of track.curves ?? []) {
        if (curve.wellId) wellIds.add(curve.wellId);
      }
    }
  }
  return wellIds;
}

function emptyPanel(name: string): Panel {
  return {
    panelId: newId(),
    name,
    depthTrack: { width: 80 },
    tracks: [],
    viewport: { ...INITIAL_VIEWPORT },
    linkedToMaster: true,
  };
}

type Canvas1Set = StoreApi<Canvas1State>['setState'];
type Canvas1Get = StoreApi<Canvas1State>['getState'];

function mutateActive(
  set: Canvas1Set,
  get: Canvas1Get,
  fn: (doc: CanvasDocument) => CanvasDocument,
): void {
  const { activeCanvasId, documents } = get();
  if (!activeCanvasId) return;
  const now = new Date().toISOString();
  const next = documents.map((d) =>
    d.canvasId === activeCanvasId ? { ...fn(d), updatedAt: now } : d,
  );
  set({ documents: next });
  markDirty(get, set, activeCanvasId);
}

const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();
const inFlightSaves = new Set<string>();
/** Canvases known to exist server-side; drives POST-first for new canvases. */
const persistedCanvasIds = new Set<string>();

function armSaveTimer(
  get: Canvas1Get,
  set: Canvas1Set,
  canvasId: string,
): void {
  const existing = saveTimers.get(canvasId);
  if (existing) clearTimeout(existing);
  saveTimers.set(
    canvasId,
    setTimeout(() => {
      saveTimers.delete(canvasId);
      void persistCanvas(get, set, canvasId);
    }, SAVE_DEBOUNCE_MS),
  );
}

function markDirty(
  get: Canvas1Get,
  set: Canvas1Set,
  canvasId: string,
): void {
  set((s) => ({
    dirty: { ...s.dirty, [canvasId]: true },
    saveStatus: { ...s.saveStatus, [canvasId]: 'saving' },
  }));
  armSaveTimer(get, set, canvasId);
}

/**
 * Persist the canvas, draining any edits that arrive mid-save.
 *
 * Terminates: the loop only continues when a real markDirty happened since
 * the previous save. The in-flight guard collapses concurrent triggers
 * (debounce timer, saveNow, mid-save edits) into one chain.
 */
async function persistCanvas(
  get: Canvas1Get,
  set: Canvas1Set,
  canvasId: string,
): Promise<void> {
  if (inFlightSaves.has(canvasId)) return;
  inFlightSaves.add(canvasId);
  try {
    for (;;) {
      const state = get();
      const doc = state.documents.find((d) => d.canvasId === canvasId);
      if (!doc) return;
      // Consume the flag before saving: edits made during the request
      // re-mark it and keep the drain loop going, nothing else does.
      set((s) => ({ dirty: { ...s.dirty, [canvasId]: false } }));
      try {
        await saveCanvasRecord(
          canvasId,
          state.names[canvasId] ?? 'Canvas 1.0',
          doc,
          persistedCanvasIds.has(canvasId) ? 'update' : 'create',
        );
        persistedCanvasIds.add(canvasId);
      } catch {
        set((s) => ({
          saveStatus: { ...s.saveStatus, [canvasId]: null },
          error: 'Could not save canvas.',
        }));
        return;
      }
      if (!get().dirty[canvasId]) {
        set((s) => ({
          saveStatus: { ...s.saveStatus, [canvasId]: 'saved' },
        }));
        return;
      }
    }
  } finally {
    inFlightSaves.delete(canvasId);
    // Edits that landed during the final request get a debounced save.
    if (get().dirty[canvasId]) armSaveTimer(get, set, canvasId);
  }
}

function primaryPanel(doc: CanvasDocument): Panel | null {
  return doc.panels?.[0] ?? null;
}

function findTrack(doc: CanvasDocument, trackId: string): { panel: Panel; index: number } | null {
  for (const panel of doc.panels ?? []) {
    const index = (panel.tracks ?? []).findIndex((t) => t.trackId === trackId);
    if (index >= 0) return { panel, index };
  }
  return null;
}

function findCurve(doc: CanvasDocument, instanceId: string): { track: Track; index: number } | null {
  for (const panel of doc.panels ?? []) {
    for (const track of panel.tracks ?? []) {
      const index = (track.curves ?? []).findIndex((c) => c.instanceId === instanceId);
      if (index >= 0) return { track, index };
    }
  }
  return null;
}

export const useCanvas1Store = create<Canvas1State>((set, get) => ({
  documents: [],
  names: {},
  activeCanvasId: null,
  curveData: new Map(),
  viewport: null,
  selection: { trackId: null, curveInstanceId: null, shading: false },
  crosshairEnabled: true,
  missingCurveIds: [],
  saveStatus: {},
  dirty: {},
  status: 'idle',
  error: null,

  loadList: async () => {
    set({ status: 'loading', error: null });
    try {
      const records = await listCanvases();
      for (const r of records) persistedCanvasIds.add(r.canvas_id);
      set({
        documents: records.map((r) => r.canvas_json),
        names: Object.fromEntries(records.map((r) => [r.canvas_id, r.name])),
        status: 'idle',
      });
    } catch (err) {
      set({
        status: 'error',
        error: err instanceof Error ? err.message : 'Could not load curve data.',
      });
    }
  },

  openOrBuildForWell: async (wellId, wellName) => {
    const state = get();
    const existing = state.documents.find((d) =>
      (d.panels ?? []).some((p) =>
        (p.tracks ?? []).some((t) => (t.curves ?? []).some((c) => c.wellId === wellId)),
      ),
    );
    if (existing) {
      await state.openCanvas(existing.canvasId);
      return;
    }
    set({ status: 'loading', error: null });
    try {
      const [layout, range] = await Promise.all([
        fetchWellAutoLayout(wellId),
        fetchWellDepthRange(wellId),
      ]);
      const doc = buildAutoLayoutCanvas(
        `${wellName} - Auto Layout`,
        layout,
        range.depth_from,
        range.depth_to,
        wellId,
        wellName,
      );
      await get().addDocument(doc, doc.name);
    } catch (err) {
      set({
        status: 'error',
        error: err instanceof Error ? err.message : 'Could not open canvas.',
      });
    }
  },

  openCanvas: async (canvasId: string) => {
    const doc = get().documents.find((d) => d.canvasId === canvasId) ?? null;
    if (!doc) {
      set({ status: 'error', error: 'Canvas not found.' });
      return;
    }
    set({
      status: 'loading',
      error: null,
      activeCanvasId: canvasId,
      selection: { trackId: null, curveInstanceId: null, shading: false },
      missingCurveIds: [],
    });
    try {
      // Validate against the curve catalog first (legacy behavior): deleted
      // curves are reported as missing without a blind /curve-data 404.
      const allIds = collectCurveIds(doc);
      const { known, missing: catalogMissing } = await filterKnownCurveIds(allIds, collectWellIds(doc));
      const settled = await Promise.allSettled(
        [...known].map(async (id) => [id, toCurveData(await fetchCurveData(id))] as const),
      );
      const entries: Array<readonly [string, CurveData]> = [];
      const fetchMissing: string[] = [];
      for (const [index, result] of settled.entries()) {
        const id = [...known][index];
        if (result.status === 'fulfilled' && id) entries.push(result.value);
        else if (id) fetchMissing.push(id);
      }
      const missing = [...new Set([...catalogMissing, ...fetchMissing])];
      const master = doc.masterViewport ?? INITIAL_VIEWPORT;
      set({
        curveData: new Map(entries),
        missingCurveIds: missing,
        viewport: { depthFrom: master.depthFrom, depthTo: master.depthTo },
        status: 'idle',
      });
    } catch (err) {
      set({
        status: 'error',
        error: err instanceof Error ? err.message : 'Could not load curve data.',
      });
    }
  },

  createCanvas: (name: string) => {    const now = new Date().toISOString();
    const doc: CanvasDocument = {
      canvasId: newId(),
      name,
      panels: [emptyPanel('Panel 1')],
      masterViewport: { ...INITIAL_VIEWPORT },
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({
      documents: [...s.documents, doc],
      names: { ...s.names, [doc.canvasId]: name },
      activeCanvasId: doc.canvasId,
      curveData: new Map(),
      viewport: { ...INITIAL_VIEWPORT },
      selection: { trackId: null, curveInstanceId: null, shading: false },
    }));
    markDirty(get, set, doc.canvasId);
  },

  addDocument: async (doc, name) => {    set((s) => ({
      documents: [...s.documents, doc],
      names: { ...s.names, [doc.canvasId]: name },
    }));
    markDirty(get, set, doc.canvasId);
    await get().openCanvas(doc.canvasId);
  },

  reloadCurveData: async () => {
    const { activeCanvasId } = get();
    if (!activeCanvasId) return;
    const doc = get().documents.find((d) => d.canvasId === activeCanvasId) ?? null;
    if (!doc) return;
    set({ status: 'loading', error: null });
    try {
      // Catalog-first validation, matching openCanvas: no blind 404 fetches.
      const allIds = collectCurveIds(doc);
      const { known, missing: catalogMissing } = await filterKnownCurveIds(allIds, collectWellIds(doc));
      const settled = await Promise.allSettled(
        [...known].map(async (id) => [id, toCurveData(await fetchCurveData(id))] as const),
      );
      const ids = [...known];
      set((s) => {
        const merged = new Map(s.curveData);
        const fetchMissing: string[] = [];
        settled.forEach((result, index) => {
          const id = ids[index];
          if (!id) return;
          if (result.status === 'fulfilled') merged.set(id, result.value[1]);
          else fetchMissing.push(id);
        });
        const missing = [...new Set([...catalogMissing, ...fetchMissing])];
        return { curveData: merged, missingCurveIds: missing, status: 'idle' as const };
      });
    } catch (err) {
      set({
        status: 'error',
        error: err instanceof Error ? err.message : 'Could not load curve data.',
      });
    }
  },

  deleteCanvas: async (canvasId: string) => {
    const { documents, activeCanvasId } = get();
    const remaining = documents.filter((d) => d.canvasId !== canvasId);
    set({
      documents: remaining,
      activeCanvasId: activeCanvasId === canvasId ? (remaining[0]?.canvasId ?? null) : activeCanvasId,
    });
    try {
      await deleteCanvasRecord(canvasId);
    } catch {
      set({ error: 'Could not delete canvas on the server.' });
    }
  },

  renameCanvas: (canvasId: string, name: string) => {
    set((s) => ({ names: { ...s.names, [canvasId]: name } }));
    mutateActive(set, get, (d) => ({ ...d, name }));
  },

  setViewport: (viewport) => {    set({ viewport });
    const { activeCanvasId } = get();
    if (activeCanvasId) {
      mutateActive(set, get, (d) => ({
        ...d,
        masterViewport: { ...viewport },
        panels: (d.panels ?? []).map((p) =>
          p.linkedToMaster ? { ...p, viewport: { ...viewport } } : p,
        ),
      }));
    }
  },

  setCrosshairEnabled: (enabled) => set({ crosshairEnabled: enabled }),

  selectTrack: (trackId) =>
    set({ selection: { trackId, curveInstanceId: null, shading: false } }),

  selectCurve: (instanceId, shading = false) =>
    set((s) => ({
      selection: { trackId: s.selection.trackId, curveInstanceId: instanceId, shading },
    })),

  addTrack: (trackType = 'curve') => {
    mutateActive(set, get, (d) => {
      const panels = [...(d.panels ?? [])];
      if (panels.length === 0) panels.push(emptyPanel('Panel 1'));
      const panel = panels[0];
      if (!panel) return d;
      const width = trackType === 'depth' ? 60 : trackType === 'zones' ? 96 : 180;
      const track: Track = {
        trackId: newId(),
        width,
        curves: [],
        trackType,
        ...(trackType === 'zones' ? { label: 'Zonation' } : {}),
      };
      panels[0] = { ...panel, tracks: [...(panel.tracks ?? []), track] };
      return { ...d, panels };
    });
  },

  removeTrack: (trackId) => {
    mutateActive(set, get, (d) => ({
      ...d,
      panels: (d.panels ?? []).map((p) => ({
        ...p,
        tracks: (p.tracks ?? []).filter((t) => t.trackId !== trackId),
      })),
    }));
    const { selection } = get();
    if (selection.trackId === trackId) {
      set({ selection: { trackId: null, curveInstanceId: null, shading: false } });
    }
  },

  moveTrack: (trackId, direction) => {
    mutateActive(set, get, (d) => ({
      ...d,
      panels: (d.panels ?? []).map((p) => {
        const tracks = [...(p.tracks ?? [])];
        const i = tracks.findIndex((t) => t.trackId === trackId);
        const j = i + direction;
        if (i < 0 || j < 0 || j >= tracks.length) return p;
        const current = tracks[i];
        const other = tracks[j];
        if (!current || !other) return p;
        tracks[i] = other;
        tracks[j] = current;
        return { ...p, tracks };
      }),
    }));
  },

  resizeTrack: (trackId, width) => {
    const clamped = Math.max(120, Math.round(width));
    mutateActive(set, get, (d) => ({
      ...d,
      panels: (d.panels ?? []).map((p) => ({
        ...p,
        tracks: (p.tracks ?? []).map((t) => (t.trackId === trackId ? { ...t, width: clamped } : t)),
      })),
    }));
  },

  updateTrack: (trackId, patch) => {
    mutateActive(set, get, (d) => ({
      ...d,
      panels: (d.panels ?? []).map((p) => ({
        ...p,
        tracks: (p.tracks ?? []).map((t) => (t.trackId === trackId ? { ...t, ...patch } : t)),
      })),
    }));
  },

  addCurve: (trackId, curve) => {
    const instanceId = newId();
    mutateActive(set, get, (d) => ({
      ...d,
      panels: (d.panels ?? []).map((p) => ({
        ...p,
        tracks: (p.tracks ?? []).map((t) =>
          t.trackId === trackId ? { ...t, curves: [...(t.curves ?? []), { ...curve, instanceId }] } : t,
        ),
      })),
    }));
    set({ selection: { trackId, curveInstanceId: instanceId, shading: false } });
  },

  removeCurve: (instanceId) => {
    mutateActive(set, get, (d) => ({
      ...d,
      panels: (d.panels ?? []).map((p) => ({
        ...p,
        tracks: (p.tracks ?? []).map((t) => ({
          ...t,
          curves: (t.curves ?? []).filter((c) => c.instanceId !== instanceId),
        })),
      })),
    }));
    const { selection } = get();
    if (selection.curveInstanceId === instanceId) {
      set((s) => ({
        selection: { trackId: s.selection.trackId, curveInstanceId: null, shading: false },
      }));
    }
  },

  updateCurve: (instanceId, patch) => {
    mutateActive(set, get, (d) => ({
      ...d,
      panels: (d.panels ?? []).map((p) => ({
        ...p,
        tracks: (p.tracks ?? []).map((t) => ({
          ...t,
          curves: (t.curves ?? []).map((c) => (c.instanceId === instanceId ? { ...c, ...patch } : c)),
        })),
      })),
    }));
  },

  reorderCurve: (instanceId, direction) => {
    mutateActive(set, get, (d) => ({
      ...d,
      panels: (d.panels ?? []).map((p) => ({
        ...p,
        tracks: (p.tracks ?? []).map((t) => {
          const curves = [...(t.curves ?? [])];
          const i = curves.findIndex((c) => c.instanceId === instanceId);
          const j = i + direction;
          if (i < 0 || j < 0 || j >= curves.length) return t;
          const current = curves[i];
          const other = curves[j];
          if (!current || !other) return t;
          curves[i] = other;
          curves[j] = current;
          return { ...t, curves };
        }),
      })),
    }));
  },

  setWellSeparatorWidth: (width) => {
    const clamped = Math.max(8, Math.round(width));
    mutateActive(set, get, (d) => ({ ...d, wellSeparatorWidth: clamped }));
  },

  saveNow: () => {
    const { activeCanvasId } = get();
    if (!activeCanvasId) return;
    const existing = saveTimers.get(activeCanvasId);
    if (existing) clearTimeout(existing);
    saveTimers.delete(activeCanvasId);
    void persistCanvas(get, set, activeCanvasId);
  },

  reset: () => {
    for (const timer of saveTimers.values()) clearTimeout(timer);
    saveTimers.clear();
    set({
      documents: [],
      names: {},
      activeCanvasId: null,
      curveData: new Map(),
      viewport: null,
      selection: { trackId: null, curveInstanceId: null, shading: false },
      missingCurveIds: [],
      saveStatus: {},
      dirty: {},
      status: 'idle',
      error: null,
    });
  },
}));

export function useCanvas1Status(): { status: Canvas1Status; error: string | null } {
  return useCanvas1Store(
    useShallow((s) => ({ status: s.status, error: s.error })),
  );
}

export function useCanvas1Active(): {
  canvasId: string | null;
  document: CanvasDocument | null;
  name: string | null;
} {
  return useCanvas1Store(
    useShallow((s) => ({
      canvasId: s.activeCanvasId,
      document: s.documents.find((d) => d.canvasId === s.activeCanvasId) ?? null,
      name: s.activeCanvasId ? (s.names[s.activeCanvasId] ?? null) : null,
    })),
  );
}

export function useCanvas1Selection(): Canvas1SelectionState {
  return useCanvas1Store((s) => s.selection);
}

/** Test seam: locate track/curve without touching the store. */
export function locateTrack(doc: CanvasDocument, trackId: string) {
  return findTrack(doc, trackId);
}

export function locateCurve(doc: CanvasDocument, instanceId: string) {
  return findCurve(doc, instanceId);
}

export function firstPanel(doc: CanvasDocument): Panel | null {
  return primaryPanel(doc);
}
