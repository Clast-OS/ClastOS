import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { ZoneSlotView } from '../host';
import { BackendRequestError } from '../../../lib/backendClient';
import { useCanvas1Store } from '../store/canvas1Store';
import type { CanvasDocument } from '../types';
import {
  buildRecolorOp,
  buildRenameOp,
  buildResizeBoundaryOp,
  buildSplitOp,
} from '../../wellCanvas/trackTypes/zonesTrackGestures';
import type { ZoneDataset, ZoneSlot } from '../../wellCanvas/types/zoneTypes';
import {
  createZoneDataset,
  fetchZoneDataset,
  postZoneEdit,
  undoZoneEdit,
} from '../../wellCanvas/zonesApi';
import { useZonesTrackStore } from '../../wellCanvas/zonesTrackStore';

export interface ZoneCreationState {
  trackId: string;
  pendingMd: number | null;
}

interface UseCanvas1Zones {
  slotsByTrack: ReadonlyMap<string, ZoneSlotView[]>;
  creation: ZoneCreationState | null;
  startCreation: (trackId: string) => void;
  cancelCreation: () => void;
  handleCanvasClick: (depth: number, trackId: string) => boolean;
  handleEscape: () => boolean;
  findBoundary: (trackId: string, depth: number, tolerance: number) => { topId: string; bottomId: string } | null;
  commitBoundary: (trackId: string, topId: string, bottomId: string, md: number) => Promise<void>;
  datasetForTrack: (trackId: string) => ZoneDataset | null;
  renameSlot: (datasetId: string, slotId: string, name: string) => Promise<void>;
  recolorSlot: (datasetId: string, slotId: string, color: string) => Promise<void>;
  undo: (datasetId: string) => Promise<void>;
  error: string | null;
}

function toSlotViews(slots: ZoneSlot[]): ZoneSlotView[] {
  return slots.map((s) => ({ top: s.top_md, base: s.base_md, name: s.zone_name, color: s.color }));
}

/** Zones domain binding for Canvas_1.0. Reuses the shared zone store + API. */
export function useCanvas1Zones(document: CanvasDocument | null): UseCanvas1Zones {
  const loadedDatasets = useZonesTrackStore((s) => s.loadedDatasets);
  const loadDataset = useZonesTrackStore((s) => s.loadDataset);
  const loadDatasetsForWell = useZonesTrackStore((s) => s.loadDatasetsForWell);
  const [creation, setCreation] = useState<ZoneCreationState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const creationRef = useRef(creation);
  creationRef.current = creation;

  const zoneTracks = useMemo(() => {
    const out: Array<{ trackId: string; datasetId: string | null; wellId: string | null }> = [];
    for (const panel of document?.panels ?? []) {
      for (const track of panel.tracks ?? []) {
        if (track.trackType !== 'zones') continue;
        out.push({ trackId: track.trackId, datasetId: track.zoneDatasetId ?? null, wellId: track.zoneWellId ?? null });
      }
    }
    return out;
  }, [document]);

  useEffect(() => {
    for (const t of zoneTracks) {
      if (t.datasetId) {
        loadDataset(t.datasetId).catch((err: unknown) => {
          // Deleted dataset: unbind the track instead of pointing at a ghost.
          if (err instanceof BackendRequestError && err.status === 404) {
            useCanvas1Store.getState().updateTrack(t.trackId, {
              zoneDatasetId: null,
              zoneDatasetName: null,
              zoneWellId: null,
              zoneWellName: null,
            });
          }
        });
      } else if (t.wellId) {
        loadDatasetsForWell(t.wellId).catch(() => undefined);
      }
    }
  }, [zoneTracks, loadDataset, loadDatasetsForWell]);

  const slotsByTrack = useMemo(() => {
    const map = new Map<string, ZoneSlotView[]>();
    for (const t of zoneTracks) {
      if (!t.datasetId) continue;
      const ds = loadedDatasets[t.datasetId];
      if (ds) map.set(t.trackId, toSlotViews(ds.slots ?? []));
    }
    return map;
  }, [zoneTracks, loadedDatasets]);

  const ensureDataset = useCallback(
    async (trackId: string, depth: number): Promise<ZoneDataset | null> => {
      const doc = useCanvas1Store.getState().documents.find(
        (d) => d.canvasId === useCanvas1Store.getState().activeCanvasId,
      );
      let wellId: string | null = null;
      let envelope = { top: depth - 10, base: depth + 10 };
      if (doc) {
        outer: for (const panel of doc.panels ?? []) {
          for (const track of panel.tracks ?? []) {
            if (track.trackId !== trackId) continue;
            if (track.zoneWellId) wellId = track.zoneWellId;
            if (typeof track.zoneEnvelopeTopMd === 'number' && typeof track.zoneEnvelopeBaseMd === 'number') {
              envelope = { top: track.zoneEnvelopeTopMd, base: track.zoneEnvelopeBaseMd };
            }
            if (track.zoneDatasetId) {
              const existing = await fetchZoneDataset(track.zoneDatasetId).catch(() => null);
              if (existing) return existing;
            }
            break outer;
          }
        }
      }
      if (!wellId) {
        for (const panel of doc?.panels ?? []) {
          for (const track of panel.tracks ?? []) {
            for (const curve of track.curves ?? []) {
              if (curve.wellId) {
                wellId = curve.wellId;
                break;
              }
            }
            if (wellId) break;
          }
          if (wellId) break;
        }
      }
      if (!wellId) {
        setError('Pick a well before creating zones.');
        return null;
      }
      await loadDatasetsForWell(wellId);
      const metas = useZonesTrackStore.getState().datasetsByWell[wellId] ?? [];
      const top = Math.min(envelope.top, depth - 1);
      const base = Math.max(envelope.base, depth + 1);
      const created = await createZoneDataset({
        well_id: wellId,
        name: `zonation_${metas.length + 1}`,
        kind: 'zonation',
        envelope_top_md: top,
        envelope_base_md: base,
      });
      useCanvas1Store.getState().updateTrack(trackId, {
        zoneDatasetId: created.id,
        zoneDatasetName: created.name,
        zoneWellId: wellId,
        zoneEnvelopeTopMd: top,
        zoneEnvelopeBaseMd: base,
      });
      await loadDataset(created.id);
      return useZonesTrackStore.getState().loadedDatasets[created.id] ?? null;
    },
    [loadDataset, loadDatasetsForWell],
  );

  const startCreation = useCallback((trackId: string) => {
    setError(null);
    setCreation({ trackId, pendingMd: null });
  }, []);

  const cancelCreation = useCallback(() => setCreation(null), []);

  const handleCanvasClick = useCallback(
    (depth: number, trackId: string): boolean => {
      const current = creationRef.current;
      if (!current || current.trackId !== trackId) return false;
      void (async () => {
        try {
          if (current.pendingMd === null) {
            setCreation({ trackId, pendingMd: depth });
            return;
          }
          const a = Math.min(current.pendingMd, depth);
          const b = Math.max(current.pendingMd, depth);
          if (b - a < 0.01) {
            setCreation({ trackId, pendingMd: null });
            return;
          }
          const ds = await ensureDataset(trackId, (a + b) / 2);
          if (!ds) return;
          let live: ZoneDataset = useZonesTrackStore.getState().loadedDatasets[ds.id] ?? ds;
          const holder = live.slots.find((s) => s.top_md <= a && s.base_md >= b);
          if (!holder) {
            setError('Clicks must fall inside a single zone slot.');
            return;
          }
          await postZoneEdit(ds.id, [buildSplitOp(holder.id, a)], live.seq);
          live = await fetchZoneDataset(ds.id);
          const second = live.slots.find((s) => s.top_md <= b && s.base_md >= b && s.id !== holder.id)
            ?? live.slots.find((s) => s.top_md <= b && s.base_md >= b);
          if (second) await postZoneEdit(ds.id, [buildSplitOp(second.id, b)], live.seq);
          await loadDataset(ds.id);
          setCreation({ trackId, pendingMd: null });
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not create zone.');
        }
      })();
      return true;
    },
    [ensureDataset, loadDataset],
  );

  const handleEscape = useCallback((): boolean => {
    if (!creationRef.current) return false;
    setCreation(null);
    return true;
  }, []);

  const findBoundary = useCallback(
    (trackId: string, depth: number, tolerance: number) => {
      const t = zoneTracks.find((z) => z.trackId === trackId);
      const ds = t?.datasetId ? loadedDatasets[t.datasetId] : undefined;
      if (!ds) return null;
      for (const slot of ds.slots) {
        if (Math.abs(slot.top_md - depth) <= tolerance) {
          const above = ds.slots.find((s) => Math.abs(s.base_md - slot.top_md) < 1e-9);
          if (above) return { topId: above.id, bottomId: slot.id };
        }
        if (Math.abs(slot.base_md - depth) <= tolerance) {
          const below = ds.slots.find((s) => Math.abs(s.top_md - slot.base_md) < 1e-9);
          if (below) return { topId: slot.id, bottomId: below.id };
        }
      }
      return null;
    },
    [zoneTracks, loadedDatasets],
  );

  const commitBoundary = useCallback(
    async (trackId: string, topId: string, bottomId: string, md: number) => {
      const t = zoneTracks.find((z) => z.trackId === trackId);
      const ds = t?.datasetId ? loadedDatasets[t.datasetId] : undefined;
      if (!ds) return;
      try {
        await postZoneEdit(ds.id, [buildResizeBoundaryOp(topId, bottomId, md)], ds.seq);
        await loadDataset(ds.id);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not resize zone.');
      }
    },
    [zoneTracks, loadedDatasets, loadDataset],
  );

  const datasetForTrack = useCallback(
    (trackId: string): ZoneDataset | null => {
      const t = zoneTracks.find((z) => z.trackId === trackId);
      if (!t?.datasetId) return null;
      return loadedDatasets[t.datasetId] ?? null;
    },
    [zoneTracks, loadedDatasets],
  );

  const renameSlot = useCallback(
    async (datasetId: string, slotId: string, name: string) => {
      const ds = loadedDatasets[datasetId];
      if (!ds) return;
      try {
        await postZoneEdit(datasetId, [buildRenameOp(slotId, name || null)], ds.seq);
        await loadDataset(datasetId);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not rename zone.');
      }
    },
    [loadedDatasets, loadDataset],
  );

  const recolorSlot = useCallback(
    async (datasetId: string, slotId: string, color: string) => {
      const ds = loadedDatasets[datasetId];
      if (!ds) return;
      try {
        await postZoneEdit(datasetId, [buildRecolorOp(slotId, color)], ds.seq);
        await loadDataset(datasetId);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not recolor zone.');
      }
    },
    [loadedDatasets, loadDataset],
  );

  const undo = useCallback(
    async (datasetId: string) => {
      try {
        await undoZoneEdit(datasetId);
        await loadDataset(datasetId);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not undo zone edit.');
      }
    },
    [loadDataset],
  );

  return {
    slotsByTrack,
    creation,
    startCreation,
    cancelCreation,
    handleCanvasClick,
    handleEscape,
    findBoundary,
    commitBoundary,
    datasetForTrack,
    renameSlot,
    recolorSlot,
    undo,
    error,
  };
}
