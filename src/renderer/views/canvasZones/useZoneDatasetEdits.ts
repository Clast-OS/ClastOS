import { useCallback } from 'react';
import type { Track } from '../../features/canvas-engine/models';
import { nextZonationName } from '../../features/wellCanvas/ZoneCreator/nextZonationName';
import { buildMergeOp } from '../../features/wellCanvas/trackTypes/zonesTrackGestures';
import type { ZoneDataset, ZoneDatasetMeta, ZoneEditOp } from '../../features/wellCanvas/types/zoneTypes';
import { createZoneDataset, postZoneEdit } from '../../features/wellCanvas/zonesApi';
import type { ZoneTrackView } from './types';
import { zoneSlots } from './slotUtils';

interface Params {
    activeCanvasId: string | null;
    primaryWellId: string | null;
    primaryWellName: string | null;
    refreshProjectBrowser: () => Promise<void>;
    loadDatasetsForWell: (wellId: string) => Promise<unknown>;
    setLoadedDataset: (dataset: ZoneDataset) => void;
    updateTrackProperties: (canvasId: string, panelId: string, trackId: string, updates: Partial<Track>) => void;
    datasetsByWell: Record<string, ZoneDatasetMeta[]>;
}

export function useZoneDatasetEdits(params: Params) {
    const applyOps = useCallback(async (dataset: ZoneDataset, ops: ZoneEditOp[]) => {
        if (ops.length === 0) return dataset;
        const result = await postZoneEdit(dataset.id, ops, dataset.seq);
        const next = { ...dataset, seq: result.new_seq, slots: result.slots };
        params.setLoadedDataset(next);
        if (next.well_id) await params.loadDatasetsForWell(next.well_id);
        return next;
    }, [params]);
    const ensureBoundary = useCallback(async (dataset: ZoneDataset, md: number) => {
        if (zoneSlots.topLevelSlots(dataset.slots).some((slot) => zoneSlots.sameDepth(slot.top_md, md) || zoneSlots.sameDepth(slot.base_md, md))) return dataset;
        const slot = zoneSlots.findContainingSlot(dataset.slots, md);
        if (!slot) throw new Error('Zone boundary must be placed inside an empty interval.');
        return applyOps(dataset, [{ op: 'split', slot_id: slot.id, split_md: md }]);
    }, [applyOps]);
    const ensureDataset = useCallback(async (view: ZoneTrackView) => {
        if (view.dataset) return view.dataset;
        if (!params.primaryWellId) throw new Error('Open a plotted well before creating zones.');
        await params.loadDatasetsForWell(params.primaryWellId);
        const existing = params.datasetsByWell[params.primaryWellId] ?? [];
        const dataset = await createZoneDataset({
            well_id: params.primaryWellId, kind: 'zonation', envelope_top_md: view.track.zoneEnvelopeTopMd ?? view.depthFrom, envelope_base_md: view.track.zoneEnvelopeBaseMd ?? view.depthTo,
            name: view.track.zoneDatasetName && view.track.zoneDatasetName !== 'Zonation' ? view.track.zoneDatasetName : nextZonationName(existing),
            description: params.primaryWellName ? `Canvas zonation for ${params.primaryWellName}` : 'Canvas zonation',
        });
        params.setLoadedDataset(dataset);
        if (params.activeCanvasId) params.updateTrackProperties(params.activeCanvasId, view.panelId, view.track.trackId, {
            label: dataset.name, zoneDatasetId: dataset.id, zoneDatasetName: dataset.name, zoneWellId: params.primaryWellId, zoneWellName: params.primaryWellName, zoneEnvelopeTopMd: dataset.envelope_top_md, zoneEnvelopeBaseMd: dataset.envelope_base_md,
        });
        await params.refreshProjectBrowser();
        return dataset;
    }, [params]);
    const createZone = useCallback(async (view: ZoneTrackView, firstMd: number, secondMd: number) => {
        const topMd = Math.min(firstMd, secondMd);
        const baseMd = Math.max(firstMd, secondMd);
        if (zoneSlots.sameDepth(topMd, baseMd)) return null;
        let dataset = await ensureDataset(view);
        zoneSlots.canCreateZone(dataset, topMd, baseMd);
        dataset = await ensureBoundary(dataset, topMd);
        dataset = await ensureBoundary(dataset, baseMd);
        const targetSlots = zoneSlots.topLevelSlots(dataset.slots).filter((slot) => slot.top_md >= topMd - zoneSlots.EPS && slot.base_md <= baseMd + zoneSlots.EPS);
        if (targetSlots.some((slot) => slot.zone_name)) throw new Error('Zones cannot overlap existing zones.');
        if (targetSlots.length > 1) dataset = await applyOps(dataset, [buildMergeOp(targetSlots.map((slot) => slot.id))]);
        const target = zoneSlots.topLevelSlots(dataset.slots).find((slot) => zoneSlots.sameDepth(slot.top_md, topMd) && zoneSlots.sameDepth(slot.base_md, baseMd));
        if (!target) throw new Error('Could not resolve the new zone interval.');
        dataset = await applyOps(dataset, zoneSlots.buildRenameOps(dataset, new Set([target.id]), false));
        await params.refreshProjectBrowser();
        return dataset;
    }, [applyOps, ensureBoundary, ensureDataset, params]);
    return { applyOps, createZone };
}
