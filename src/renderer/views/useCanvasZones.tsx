import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import { computePanelViewport } from '../features/canvas-engine/computePanelViewport';
import { HEADER_HEIGHT } from '../features/canvas-engine/DepthTrack';
import type { CanvasDocument, Track } from '../features/canvas-engine/models';
import { BackendRequestError } from '../lib/backendErrors';
import { useProjectStore } from '../shared/stores/projectStore';
import { createZoneDataset, postZoneEdit } from '../features/wellCanvas/zonesApi';
import { useZonesTrackStore } from '../features/wellCanvas/zonesTrackStore';
import { DEFAULT_PALETTE } from '../features/wellCanvas/trackTypes/zonesSlotColors';
import { nextZonationName } from '../features/wellCanvas/ZoneCreator/nextZonationName';
import type {
    ZoneDataset,
    ZoneEditOp,
    ZoneSlot,
} from '../features/wellCanvas/types/zoneTypes';
import type { TrackLayoutItem } from './useCanvasViewLayoutSelectors';
import { useCanvasStore } from '../stores/canvasStore';
import { usePropertiesStore } from '../stores/propertiesStore';
import { consumeZoneMouse } from './zoneCreationMouse';

const SNAP_PX = 10;
const EPS = 1e-6;

interface ZoneTrackView {
    panelId: string;
    panelName: string;
    track: Track;
    x: number;
    width: number;
    height: number;
    depthFrom: number;
    depthTo: number;
    pixelsPerUnit: number;
    dataset: ZoneDataset | null;
    slots: ZoneSlot[];
}

interface BoundaryHit {
    md: number;
    topSlotId: string;
    bottomSlotId: string;
}

interface DragState extends BoundaryHit {
    trackId: string;
    panelId: string;
    currentMd: number;
}

interface ZoneState {
    pendingMd: number | null;
    cursorMd: number | null;
    hoverBoundary: DragState | null;
    dragBoundary: DragState | null;
    snapMd: number | null;
}

interface Params {
    activeCanvas: CanvasDocument | null;
    activeCanvasId: string | null;
    primaryWellId: string | null;
    primaryWellName: string | null;
    focusSurface: () => void;
    surfaceHeight: number;
    trackLayoutItems: TrackLayoutItem[];
    updateTrackProperties: (canvasId: string, panelId: string, trackId: string, updates: Partial<Track>) => void;
    removeTrack: (canvasId: string, panelId: string, trackId: string) => void;
    setError: (message: string | null) => void;
}

function topLevelSlots(slots: ZoneSlot[]): ZoneSlot[] {
    return slots.filter((slot) => slot.parent_slot_id === null).sort((a, b) => a.top_md - b.top_md);
}

function namedSlots(slots: ZoneSlot[]): ZoneSlot[] {
    return topLevelSlots(slots).filter((slot) => Boolean(slot.zone_name));
}

function sameDepth(a: number, b: number): boolean {
    return Math.abs(a - b) <= EPS;
}

function overlaps(aTop: number, aBase: number, bTop: number, bBase: number): boolean {
    return Math.min(aBase, bBase) - Math.max(aTop, bTop) > EPS;
}

function getTrackView(trackId: string | null, views: ZoneTrackView[]): ZoneTrackView | null {
    return trackId ? views.find((view) => view.track.trackId === trackId) ?? null : null;
}

function toBodyY(view: ZoneTrackView, md: number): number {
    return (md - view.depthFrom) * view.pixelsPerUnit;
}

function toDepth(view: ZoneTrackView, localY: number): number {
    return view.depthFrom + localY / Math.max(view.pixelsPerUnit, Number.MIN_VALUE);
}

function clampDepth(view: ZoneTrackView, md: number): number {
    return Math.min(Math.max(md, view.depthFrom), view.depthTo);
}

function findContainingSlot(slots: ZoneSlot[], md: number): ZoneSlot | null {
    return topLevelSlots(slots).find((slot) => md > slot.top_md + EPS && md < slot.base_md - EPS) ?? null;
}

function buildRenameOps(dataset: ZoneDataset, forceNamedIds: Set<string>, fillGaps: boolean): ZoneEditOp[] {
    let index = 0;
    return topLevelSlots(dataset.slots).flatMap((slot) => {
        const shouldName = fillGaps || forceNamedIds.has(slot.id) || Boolean(slot.zone_name);
        const nextName = shouldName ? `Zone ${++index}` : null;
        const nextColor = shouldName ? DEFAULT_PALETTE[(index - 1) % DEFAULT_PALETTE.length] : null;
        const ops: ZoneEditOp[] = [];
        if (slot.zone_name !== nextName) ops.push({ op: 'rename', slot_id: slot.id, zone_name: nextName });
        if (nextColor && slot.color !== nextColor) ops.push({ op: 'recolor', slot_id: slot.id, color: nextColor });
        return ops;
    });
}

function findBoundaryHit(view: ZoneTrackView, localY: number): BoundaryHit | null {
    const slots = topLevelSlots(view.slots);
    let hit: BoundaryHit | null = null;
    for (let index = 0; index < slots.length - 1; index += 1) {
        const topSlot = slots[index];
        const bottomSlot = slots[index + 1];
        if (!topSlot.zone_name && !bottomSlot.zone_name) continue;
        const y = toBodyY(view, topSlot.base_md);
        if (Math.abs(localY - y) <= SNAP_PX) {
            hit = { md: topSlot.base_md, topSlotId: topSlot.id, bottomSlotId: bottomSlot.id };
            break;
        }
    }
    return hit;
}

function findSnapMd(view: ZoneTrackView, localY: number): number | null {
    let match: number | null = null;
    let best = SNAP_PX + 1;
    namedSlots(view.slots).forEach((slot) => {
        [slot.top_md, slot.base_md].forEach((md) => {
            const distance = Math.abs(localY - toBodyY(view, md));
            if (distance <= SNAP_PX && distance < best) {
                best = distance;
                match = md;
            }
        });
    });
    return match;
}

function canCreateZone(dataset: ZoneDataset, topMd: number, baseMd: number): void {
    namedSlots(dataset.slots).forEach((slot) => {
        if (overlaps(topMd, baseMd, slot.top_md, slot.base_md)) {
            throw new Error('Zones cannot overlap existing zones.');
        }
    });
}

function formatDepth(md: number): string {
    return `MD ${md.toFixed(2)}`;
}

export function useCanvasZones(params: Params): {
    beginZoneCreation: (trackId: string) => void;
    finalizeCreation: (fillGaps: boolean) => Promise<void>;
    zonesOverlay: ReactNode;
    zoneCreationMode: boolean;
} {
    const {
        activeCanvas,
        activeCanvasId,
        primaryWellId,
        primaryWellName,
        focusSurface,
        surfaceHeight,
        trackLayoutItems,
        updateTrackProperties,
        removeTrack,
        setError,
    } = params;
    const refreshProjectBrowser = useProjectStore((state) => state.refreshProjectBrowser);
    const datasetsByWell = useZonesTrackStore((state) => state.datasetsByWell);
    const loadedDatasets = useZonesTrackStore((state) => state.loadedDatasets);
    const loadDatasetsForWell = useZonesTrackStore((state) => state.loadDatasetsForWell);
    const loadDataset = useZonesTrackStore((state) => state.loadDataset);
    const setLoadedDataset = useZonesTrackStore((state) => state.setLoadedDataset);
    const activeTrackId = useCanvasStore((s) => s.zoneCreationTrackId);
    const setZoneCreationExitPromptTrackId = useCanvasStore((s) => s.setZoneCreationExitPromptTrackId);
    const setZoneCreationTrackId = useCanvasStore((s) => s.setZoneCreationTrackId);
    const selectTrack = useCanvasStore((s) => s.selectTrack);
    const openPropertiesPanel = useCanvasStore((s) => s.openPropertiesPanel);

    const dragCommitInFlightRef = useRef(false);
    const missingDatasetIdsRef = useRef(new Set<string>());
    const [state, setState] = useState<ZoneState>({
        pendingMd: null,
        cursorMd: null,
        hoverBoundary: null,
        dragBoundary: null,
        snapMd: null,
    });

    const zoneTrackViews = useMemo(() => {
        if (!activeCanvas || surfaceHeight <= HEADER_HEIGHT) return [];
        return activeCanvas.panels.flatMap((panel) => {
            const viewport = computePanelViewport(panel, surfaceHeight);
            return panel.tracks
                .filter((track) => track.trackType === 'zones')
                .map((track) => {
                    const layout = trackLayoutItems.find((item) => item.trackId === track.trackId);
                    if (!layout) return null;
                    const datasetId = track.zoneDatasetId ?? null;
                    const dataset = datasetId ? loadedDatasets[datasetId] ?? null : null;
                    return {
                        panelId: panel.panelId,
                        panelName: panel.name,
                        track,
                        x: layout.x,
                        width: layout.width,
                        height: surfaceHeight - HEADER_HEIGHT,
                        depthFrom: viewport.depthFrom,
                        depthTo: viewport.depthTo,
                        pixelsPerUnit: viewport.pixelsPerUnit,
                        dataset,
                        slots: dataset?.slots ?? [],
                    };
                })
                .filter((item): item is ZoneTrackView => item !== null);
        });
    }, [activeCanvas, loadedDatasets, surfaceHeight, trackLayoutItems]);

    useEffect(() => {
        zoneTrackViews.forEach((view) => {
            const datasetId = view.track.zoneDatasetId;
            if (!datasetId || view.dataset || missingDatasetIdsRef.current.has(datasetId)) return;
            void loadDataset(datasetId).catch((error) => {
                if (error instanceof BackendRequestError && error.status === 404) {
                    missingDatasetIdsRef.current.add(datasetId);
                    if (!activeCanvasId) return;
                    updateTrackProperties(activeCanvasId, view.panelId, view.track.trackId, {
                        zoneDatasetId: null,
                        zoneDatasetName: null,
                        zoneWellId: null,
                        zoneWellName: null,
                        zoneEnvelopeTopMd: null,
                        zoneEnvelopeBaseMd: null,
                    });
                    return;
                }
                setError(error instanceof Error ? error.message : 'Failed to load zonation dataset.');
            });
        });
    }, [activeCanvasId, loadDataset, setError, updateTrackProperties, zoneTrackViews]);

    useEffect(() => {
        if (!activeCanvasId) return;
        zoneTrackViews.forEach((view) => {
            if (!view.dataset) return;
            if (
                view.track.label === view.dataset.name
                && view.track.zoneDatasetName === view.dataset.name
                && view.track.zoneEnvelopeTopMd === view.dataset.envelope_top_md
                && view.track.zoneEnvelopeBaseMd === view.dataset.envelope_base_md
            ) return;
            updateTrackProperties(activeCanvasId, view.panelId, view.track.trackId, {
                label: view.dataset.name,
                zoneDatasetName: view.dataset.name,
                zoneEnvelopeTopMd: view.dataset.envelope_top_md,
                zoneEnvelopeBaseMd: view.dataset.envelope_base_md,
            });
        });
    }, [activeCanvasId, updateTrackProperties, zoneTrackViews]);

    const beginZoneCreation = useCallback((trackId: string) => {
        focusSurface();
        const latestCanvasId = activeCanvasId ?? useCanvasStore.getState().activeCanvasId;
        const latestCanvas = useCanvasStore.getState().canvases.find((canvas) => canvas.canvasId === latestCanvasId) ?? null;
        const panel = latestCanvas?.panels.find((item) => item.tracks.some((track) => track.trackId === trackId)) ?? null;
        const viewport = panel ? computePanelViewport(panel, surfaceHeight) : null;
        setZoneCreationTrackId(trackId);
        selectTrack(trackId);
        openPropertiesPanel();
        if (latestCanvasId) {
            usePropertiesStore.getState().setContext({ type: 'track', canvasId: latestCanvasId, trackId });
        }
        setZoneCreationExitPromptTrackId(null);
        setState({
            pendingMd: null,
            cursorMd: viewport ? (viewport.depthFrom + viewport.depthTo) / 2 : null,
            hoverBoundary: null,
            dragBoundary: null,
            snapMd: null,
        });
    }, [activeCanvasId, focusSurface, openPropertiesPanel, selectTrack, setZoneCreationExitPromptTrackId, setZoneCreationTrackId, surfaceHeight]);

    const applyOps = useCallback(async (dataset: ZoneDataset, ops: ZoneEditOp[]) => {
        if (ops.length === 0) return dataset;
        const result = await postZoneEdit(dataset.id, ops, dataset.seq);
        const next = { ...dataset, seq: result.new_seq, slots: result.slots };
        setLoadedDataset(next);
        if (next.well_id) await loadDatasetsForWell(next.well_id);
        return next;
    }, [loadDatasetsForWell, setLoadedDataset]);

    const ensureBoundary = useCallback(async (dataset: ZoneDataset, md: number) => {
        if (topLevelSlots(dataset.slots).some((slot) => sameDepth(slot.top_md, md) || sameDepth(slot.base_md, md))) {
            return dataset;
        }
        const slot = findContainingSlot(dataset.slots, md);
        if (!slot) throw new Error('Zone boundary must be placed inside an empty interval.');
        return applyOps(dataset, [{ op: 'split', slot_id: slot.id, split_md: md }]);
    }, [applyOps]);

    const ensureDataset = useCallback(async (view: ZoneTrackView) => {
        if (view.dataset) return view.dataset;
        if (!primaryWellId) throw new Error('Open a plotted well before creating zones.');
        await loadDatasetsForWell(primaryWellId);
        const existing = useZonesTrackStore.getState().datasetsByWell[primaryWellId]
            ?? datasetsByWell[primaryWellId]
            ?? [];
        const dataset = await createZoneDataset({
            well_id: primaryWellId,
            name: view.track.zoneDatasetName && view.track.zoneDatasetName !== 'Zonation'
                ? view.track.zoneDatasetName
                : nextZonationName(existing),
            kind: 'zonation',
            envelope_top_md: view.track.zoneEnvelopeTopMd ?? view.depthFrom,
            envelope_base_md: view.track.zoneEnvelopeBaseMd ?? view.depthTo,
            description: primaryWellName ? `Canvas zonation for ${primaryWellName}` : 'Canvas zonation',
        });
        setLoadedDataset(dataset);
        if (activeCanvasId) {
            updateTrackProperties(activeCanvasId, view.panelId, view.track.trackId, {
                label: dataset.name,
                zoneDatasetId: dataset.id,
                zoneDatasetName: dataset.name,
                zoneWellId: primaryWellId,
                zoneWellName: primaryWellName,
                zoneEnvelopeTopMd: dataset.envelope_top_md,
                zoneEnvelopeBaseMd: dataset.envelope_base_md,
            });
        }
        await refreshProjectBrowser();
        return dataset;
    }, [
        activeCanvasId,
        primaryWellId,
        primaryWellName,
        refreshProjectBrowser,
        loadDatasetsForWell,
        setLoadedDataset,
        updateTrackProperties,
        datasetsByWell,
    ]);

    const createZone = useCallback(async (view: ZoneTrackView, firstMd: number, secondMd: number) => {
        const topMd = Math.min(firstMd, secondMd);
        const baseMd = Math.max(firstMd, secondMd);
        if (sameDepth(topMd, baseMd)) return;
        let dataset = await ensureDataset(view);
        canCreateZone(dataset, topMd, baseMd);
        dataset = await ensureBoundary(dataset, topMd);
        dataset = await ensureBoundary(dataset, baseMd);
        const targetSlots = topLevelSlots(dataset.slots).filter((slot) => slot.top_md >= topMd - EPS && slot.base_md <= baseMd + EPS);
        if (targetSlots.some((slot) => slot.zone_name)) throw new Error('Zones cannot overlap existing zones.');
        if (targetSlots.length > 1) {
            dataset = await applyOps(dataset, [{ op: 'merge', slot_ids: targetSlots.map((slot) => slot.id) }]);
        }
        const target = topLevelSlots(dataset.slots).find((slot) => sameDepth(slot.top_md, topMd) && sameDepth(slot.base_md, baseMd));
        if (!target) throw new Error('Could not resolve the new zone interval.');
        dataset = await applyOps(dataset, buildRenameOps(dataset, new Set([target.id]), false));
        await refreshProjectBrowser();
        setState((current) => ({ ...current, pendingMd: null, snapMd: null }));
        return dataset;
    }, [applyOps, ensureBoundary, ensureDataset]);

    const finalizeCreation = useCallback(async (fillGaps: boolean) => {
        const view = getTrackView(activeTrackId, zoneTrackViews);
        if (!view) {
            setZoneCreationTrackId(null);
            setZoneCreationExitPromptTrackId(null);
            setState((current) => ({ ...current, pendingMd: null, cursorMd: null }));
            return;
        }
        try {
            if (!view.track.zoneDatasetId || !view.dataset) {
                if (activeCanvasId) removeTrack(activeCanvasId, view.panelId, view.track.trackId);
            } else {
                await applyOps(view.dataset, buildRenameOps(view.dataset, new Set(), fillGaps));
            }
            setZoneCreationTrackId(null);
            setZoneCreationExitPromptTrackId(null);
            setState({
                pendingMd: null,
                cursorMd: null,
                hoverBoundary: null,
                dragBoundary: null,
                snapMd: null,
            });
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Failed to exit zone creation mode.');
        }
    }, [activeCanvasId, activeTrackId, applyOps, removeTrack, setError, setZoneCreationExitPromptTrackId, setZoneCreationTrackId, zoneTrackViews]);

    const commitDrag = useCallback(async () => {
        const drag = state.dragBoundary;
        if (!drag || dragCommitInFlightRef.current) return;
        const view = getTrackView(drag.trackId, zoneTrackViews);
        if (!view?.dataset) return;
        dragCommitInFlightRef.current = true;
        try {
            const dataset = await applyOps(view.dataset, [{
                op: 'resize_boundary',
                top_slot_id: drag.topSlotId,
                bottom_slot_id: drag.bottomSlotId,
                new_md: drag.currentMd,
            }]);
            await applyOps(dataset, buildRenameOps(dataset, new Set(), false));
            await refreshProjectBrowser();
            setState((current) => ({ ...current, dragBoundary: null, hoverBoundary: null }));
        } catch (error) {
            setState((current) => ({ ...current, dragBoundary: null }));
            setError(error instanceof Error ? error.message : 'Failed to move the zone boundary.');
        } finally {
            dragCommitInFlightRef.current = false;
        }
    }, [applyOps, refreshProjectBrowser, setError, state.dragBoundary, zoneTrackViews]);

    useEffect(() => {
        if (!state.dragBoundary) return undefined;
        const handleMouseUp = () => { void commitDrag(); };
        window.addEventListener('mouseup', handleMouseUp);
        return () => window.removeEventListener('mouseup', handleMouseUp);
    }, [commitDrag, state.dragBoundary]);

    const updateHover = useCallback((view: ZoneTrackView, localY: number) => {
        const boundary = findBoundaryHit(view, localY);
        setState((current) => ({
            ...current,
            hoverBoundary: boundary ? {
                ...boundary,
                trackId: view.track.trackId,
                panelId: view.panelId,
                currentMd: boundary.md,
            } : null,
            snapMd: activeTrackId === view.track.trackId ? findSnapMd(view, localY) : current.snapMd,
        }));
    }, [activeTrackId]);

    const handleTrackMove = useCallback((view: ZoneTrackView, event: ReactMouseEvent<HTMLDivElement>) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const localY = event.clientY - rect.top;
        if (state.dragBoundary?.trackId === view.track.trackId) {
            const topSlot = view.slots.find((slot) => slot.id === state.dragBoundary?.topSlotId);
            const bottomSlot = view.slots.find((slot) => slot.id === state.dragBoundary?.bottomSlotId);
            if (!topSlot || !bottomSlot) return;
            const minMd = topSlot.top_md + EPS;
            const maxMd = bottomSlot.base_md - EPS;
            const nextMd = Math.min(Math.max(toDepth(view, localY), minMd), maxMd);
            setState((current) => current.dragBoundary ? {
                ...current,
                dragBoundary: { ...current.dragBoundary, currentMd: nextMd },
            } : current);
            return;
        }
        updateHover(view, localY);
    }, [state.dragBoundary, updateHover]);

    const handleTrackLeave = useCallback(() => {
        if (state.dragBoundary) return;
        setState((current) => ({ ...current, hoverBoundary: null }));
    }, [state.dragBoundary]);

    const handleTrackDown = useCallback((view: ZoneTrackView, event: ReactMouseEvent<HTMLDivElement>) => {
        focusSurface();
        if (!consumeZoneMouse(event)) return;
        setZoneCreationExitPromptTrackId(null);
        const rect = event.currentTarget.getBoundingClientRect();
        const localY = event.clientY - rect.top;
        const boundary = findBoundaryHit(view, localY);
        if (!boundary) return;
        setState((current) => ({
            ...current,
            dragBoundary: {
                ...boundary,
                trackId: view.track.trackId,
                panelId: view.panelId,
                currentMd: boundary.md,
            },
        }));
    }, [focusSurface, setZoneCreationExitPromptTrackId]);

    const handleCanvasMove = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
        const activeView = getTrackView(activeTrackId, zoneTrackViews);
        if (!activeView) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const localY = event.clientY - rect.top;
        const cursorMd = clampDepth(activeView, toDepth(activeView, localY));
        setState((current) => ({
            ...current,
            cursorMd,
            hoverBoundary: null,
            snapMd: findSnapMd(activeView, localY),
        }));
    }, [activeTrackId, zoneTrackViews]);

    const handleCanvasClick = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
        focusSurface();
        if (!consumeZoneMouse(event)) return;
        const activeView = getTrackView(activeTrackId, zoneTrackViews);
        if (!activeView) return;
        setZoneCreationExitPromptTrackId(null);
        const rect = event.currentTarget.getBoundingClientRect();
        const localY = event.clientY - rect.top;
        const rawMd = clampDepth(activeView, toDepth(activeView, localY));
        const nextMd = state.snapMd ?? rawMd;
        if (state.pendingMd === null) {
            setState((current) => ({ ...current, pendingMd: nextMd }));
            return;
        }
        void createZone(activeView, state.pendingMd, nextMd).catch((error) => {
            setError(error instanceof Error ? error.message : 'Failed to create the zone.');
        });
    }, [createZone, focusSurface, setError, setZoneCreationExitPromptTrackId, activeTrackId, state.pendingMd, state.snapMd, zoneTrackViews]);

    const creationView = getTrackView(activeTrackId, zoneTrackViews);
    const cursorLineMd = state.snapMd ?? state.cursorMd;
    const cursorDepthLabel = cursorLineMd === null ? null : formatDepth(cursorLineMd);
    const activeBoundaryY = creationView && state.snapMd !== null ? toBodyY(creationView, state.snapMd) : null;
    const cursorLineY = creationView && cursorLineMd !== null ? toBodyY(creationView, cursorLineMd) : null;
    const dragBoundaryY = creationView && state.dragBoundary ? toBodyY(creationView, state.dragBoundary.currentMd) : null;
    const pendingY = creationView && state.pendingMd !== null ? toBodyY(creationView, state.pendingMd) : null;
    const zoneCreationMode = activeTrackId !== null;

    const zonesOverlay = activeCanvas ? (
        <div className="absolute inset-0 pointer-events-none">
            {zoneTrackViews.map((view) => (
                <div key={`zones-${view.track.trackId}`} className="absolute z-10 pointer-events-none"
                    style={{ left: view.x, top: HEADER_HEIGHT, width: view.width, height: view.height }}>
                    {topLevelSlots(view.slots).filter((slot) => slot.zone_name).map((slot, index) => (
                        <div key={slot.id} className="absolute left-[4px] right-[4px] rounded-[6px] border border-white/20 bg-white/10 px-2 py-1"
                            style={{
                                top: `${toBodyY(view, slot.top_md)}px`,
                                height: `${Math.max((slot.base_md - slot.top_md) * view.pixelsPerUnit, 2)}px`,
                                backgroundColor: `${(slot.color ?? DEFAULT_PALETTE[index % DEFAULT_PALETTE.length])}66`,
                            }}>
                            <div className="text-[10px] text-white font-medium truncate">{slot.zone_name}</div>
                        </div>
                    ))}
                    {creationView?.track.trackId === view.track.trackId && activeBoundaryY !== null && (
                        <div className="absolute right-2 w-3 h-3 rotate-45 border border-[#34D399] bg-[#34D399]/25"
                            style={{ top: `${activeBoundaryY - 6}px` }} />
                    )}
                    {!view.track.zoneDatasetId && creationView?.track.trackId === view.track.trackId && (
                        <div className="absolute inset-x-2 top-3 rounded-[6px] border border-dashed border-[#34D399]/60 bg-[#052E2B]/80 px-2 py-2 text-[11px] text-[#D1FAE5]">
                            {state.pendingMd === null ? 'Click the first zone edge.' : 'Click the second edge to create the zone.'}
                        </div>
                    )}
                </div>
            ))}
            {zoneCreationMode && (
                <div
                    className="absolute left-0 right-0 bottom-0 z-20 pointer-events-auto"
                    style={{ top: HEADER_HEIGHT, cursor: 'crosshair' }}
                    onMouseMove={handleCanvasMove}
                    onMouseLeave={() => setState((current) => ({ ...current, cursorMd: null, hoverBoundary: null, snapMd: null }))}
                    onClick={handleCanvasClick}
                    onContextMenu={(event) => {
                        event.preventDefault();
                        focusSurface();
                        if (activeTrackId) {
                            selectTrack(activeTrackId);
                            openPropertiesPanel();
                        }
                    }}
                >
                    {cursorLineY !== null && (
                        <div className="absolute left-0 right-0 border-t border-[#34D399]/70"
                            style={{ top: `${cursorLineY}px` }} />
                    )}
                    {cursorLineY !== null && cursorDepthLabel !== null && (
                        <div className="absolute right-2 rounded-[6px] border border-[#34D399]/60 bg-[#052E2B]/90 px-2 py-1 text-[11px] font-jetbrains text-[#D1FAE5]"
                            style={{ top: `${Math.min(Math.max(cursorLineY - 12, 4), Math.max(surfaceHeight - HEADER_HEIGHT - 28, 4))}px` }}>
                            {cursorDepthLabel}
                        </div>
                    )}
                    {pendingY !== null && (
                        <div className="absolute left-0 right-0 border-t border-dashed border-[#34D399]"
                            style={{ top: `${pendingY}px` }} />
                    )}
                    {dragBoundaryY !== null && (
                        <div className="absolute left-0 right-0 border-t-2 border-warning"
                            style={{ top: `${dragBoundaryY}px` }} />
                    )}
                </div>
            )}
            {!zoneCreationMode && zoneTrackViews.map((view) => (
                <div
                    key={`capture-${view.track.trackId}`}
                    className="absolute z-20 pointer-events-auto"
                    style={{
                        left: view.x,
                        top: HEADER_HEIGHT,
                        width: view.width,
                        height: view.height,
                        cursor: state.hoverBoundary?.trackId === view.track.trackId || state.dragBoundary?.trackId === view.track.trackId
                            ? 'ns-resize'
                            : 'default',
                    }}
                    onMouseMove={(event) => handleTrackMove(view, event)}
                    onMouseLeave={handleTrackLeave}
                    onMouseDown={(event) => handleTrackDown(view, event)}
                />
            ))}
        </div>
    ) : null;

    return {
        beginZoneCreation,
        finalizeCreation,
        zonesOverlay,
        zoneCreationMode,
    };
}
