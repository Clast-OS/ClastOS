import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    ArrowLeftToLine,
    ArrowRightToLine,
    Crosshair,
    Layers,
    PaintBucket,
    Plus,
    RefreshCw,
    Ruler,
    Save,
    ZoomIn,
    ZoomOut,
} from 'lucide-react';
import { CanvasEngine } from '../canvas/CanvasEngine';
import type { CurveDropTarget } from '../canvas/CanvasEngine';
import CanvasTabBar from '../canvas/CanvasTabBar';
import CurveValueTooltip from '../canvas/CurveValueTooltip';
import type { CanvasLayoutTemplateId } from '../canvas/layoutTemplates';
import PropertiesPanel from '../canvas/PropertiesPanel';
import { getCurvePreset, type CurvePresetId } from '../canvas/curvePresets';
import { useAppStore } from '../stores/appStore';
import { CURVE_DRAG_MIME, type CurveDragPayload } from '../canvas/dragPayload';
import type { CurveData, CurveOnTrack } from '../canvas/models';
import { DEPTH_TRACK_WIDTH, HEADER_HEIGHT } from '../canvas/DepthTrack';
import { BackendRequestError, fetchBackendJson } from '../lib/backendClient';
import { formationTopsApi } from '../lib/formationTopsApi';
import { findNearestDepth, valueToPixel } from '../canvas/viewportUtils';
import { useShallow } from 'zustand/react/shallow';
import { useCanvasStore } from '../stores/canvasStore';
import { useProjectStore } from '../stores/projectStore';

interface CurveMetadata {
    curve_id: string;
    curve_name: string;
    unit: string;
    dataset_name: string;
    point_count: number;
    depth_from: number;
    depth_to: number;
    display_defaults?: {
        color_hex: string;
        scale_min: number | null;
        scale_max: number | null;
        scale_type: 'linear' | 'log';
        scale_reversed: boolean;
    };
}

interface CurveDataResponse {
    curve_id: string;
    curve_name: string;
    unit: string;
    depth_from: number;
    depth_to: number;
    depth: number[];
    value: Array<number | null>;
    quality_flags: number[];
    point_count: number;
    min_value: number | null;
    max_value: number | null;
    null_count: number;
}

interface DepthRangeResponse {
    depth_from: number;
    depth_to: number;
}

interface WellCanvasViewProps {
    isVisible?: boolean;
}

const WellCanvasView: React.FC<WellCanvasViewProps> = ({ isVisible = true }) => {
    const activeTheme = useAppStore((s) => s.activeTheme);
    const surfaceRef = useRef<HTMLDivElement>(null);
    const scrollRef = useRef<HTMLDivElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const engineRef = useRef<CanvasEngine | null>(null);
    const curveDataMapRef = useRef<Map<string, CurveData>>(new Map());
    const curveMetadataByWellRef = useRef<Record<string, CurveMetadata[]>>({});
    const wellDepthRangeByWellRef = useRef<Record<string, { depthFrom: number; depthTo: number }>>({});
    const requiredCurveRefsRef = useRef<Array<{ curveId: string; wellId: string }>>([]);
    const missingCurveIdsRef = useRef<Set<string>>(new Set());
    const linkedSelectionSignatureRef = useRef('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isDragOver, setIsDragOver] = useState(false);
    const [curveDataVersion, setCurveDataVersion] = useState(0);
    const [cursorPosition, setCursorPosition] = useState<{ x: number; y: number } | null>(null);
    const [surfaceSize, setSurfaceSize] = useState({ width: 0, height: 0 });
    const [isJumpDepthOpen, setIsJumpDepthOpen] = useState(false);
    const [jumpDepthDraft, setJumpDepthDraft] = useState('');
    const [isResizingTrack, setIsResizingTrack] = useState(false);
    const [isDraggingTrack, setIsDraggingTrack] = useState(false);
    const [isDraggingBaseline, setIsDraggingBaseline] = useState(false);
    const trackResizeRef = useRef<{ panelId: string; trackId: string; startX: number; startWidth: number } | null>(null);
    const trackDragRef = useRef<{ panelId: string; trackId: string; startIndex: number; startX: number; hasMoved: boolean } | null>(null);
    const baselineDragRef = useRef<{ panelId: string; trackId: string; curve: CurveOnTrack } | null>(null);
    const pendingAdditiveSelectRef = useRef(false);
    const fillOrderSeedRef = useRef(1);
    const [canvasContextMenu, setCanvasContextMenu] = useState<{
        x: number;
        y: number;
        localX: number;
        dropTarget: CurveDropTarget | null;
    } | null>(null);
    const { currentProjectPath, activeProject } = useProjectStore(useShallow((s) => ({ currentProjectPath: s.currentProjectPath, activeProject: s.activeProject })));

    const {
        canvases,
        activeCanvasId,
        activeWellId,
        selectedTrackId,
        selectedCurveInstanceId,
        selectedCurveSubItem,
        selectedCurveInstanceIds,
        inspectorItem,
        cursorDepth,
        isPropertiesPanelOpen,
        crosshairEnabled,
        saveStatusByCanvasId,
        createCanvas,
        createCanvasFromTemplate,
        deleteCanvas,
        renameCanvas,
        reorderCanvases,
        setActiveCanvas,
        setActiveWell,
        selectCurve,
        selectTrack,
        closePropertiesPanel,
        addTrack,
        addCurveToTrack,
        updateCurveProperties,
        updateTrackProperties,
        reorderTrack,
        updatePanelViewport,
        removeCurveFromTrack,
        removeTrack,
        saveCanvasesToDB,
        toggleCrosshair,
    } = useCanvasStore(useShallow((s) => ({
        canvases: s.canvases,
        activeCanvasId: s.activeCanvasId,
        activeWellId: s.activeWellId,
        selectedTrackId: s.selectedTrackId,
        selectedCurveInstanceId: s.selectedCurveInstanceId,
        selectedCurveSubItem: s.selectedCurveSubItem,
        selectedCurveInstanceIds: s.selectedCurveInstanceIds,
        inspectorItem: s.inspectorItem,
        cursorDepth: s.cursorDepth,
        isPropertiesPanelOpen: s.isPropertiesPanelOpen,
        crosshairEnabled: s.crosshairEnabled,
        saveStatusByCanvasId: s.saveStatusByCanvasId,
        createCanvas: s.createCanvas,
        createCanvasFromTemplate: s.createCanvasFromTemplate,
        deleteCanvas: s.deleteCanvas,
        renameCanvas: s.renameCanvas,
        reorderCanvases: s.reorderCanvases,
        setActiveCanvas: s.setActiveCanvas,
        setActiveWell: s.setActiveWell,
        selectCurve: s.selectCurve,
        selectTrack: s.selectTrack,
        closePropertiesPanel: s.closePropertiesPanel,
        addTrack: s.addTrack,
        addCurveToTrack: s.addCurveToTrack,
        updateCurveProperties: s.updateCurveProperties,
        updateTrackProperties: s.updateTrackProperties,
        reorderTrack: s.reorderTrack,
        updatePanelViewport: s.updatePanelViewport,
        removeCurveFromTrack: s.removeCurveFromTrack,
        removeTrack: s.removeTrack,
        saveCanvasesToDB: s.saveCanvasesToDB,
        toggleCrosshair: s.toggleCrosshair,
    })));

    const { selectedDepths, selectionColor } = useAppStore(useShallow((s) => ({ selectedDepths: s.selectedDepths, selectionColor: s.selectionColor })));

    const activeCanvas = useMemo(
        () => canvases.find((canvas) => canvas.canvasId === activeCanvasId) ?? null,
        [activeCanvasId, canvases],
    );

    const trackLayout = useMemo(() => {
        const items: Array<{ panelId: string; trackId: string; x: number; width: number }> = [];
        let currentX = DEPTH_TRACK_WIDTH;

        if (activeCanvas) {
            activeCanvas.panels.forEach((panel) => {
                panel.tracks.forEach((track) => {
                    items.push({
                        panelId: panel.panelId,
                        trackId: track.trackId,
                        x: currentX,
                        width: track.width,
                    });
                    currentX += track.width;
                });
            });
        }

        return {
            items,
            totalWidth: currentX,
        };
    }, [activeCanvas]);

    const selectedTrack = useMemo(() => {
        if (!activeCanvas || !selectedTrackId) {
            return null;
        }

        for (const panel of activeCanvas.panels) {
            const track = panel.tracks.find((item) => item.trackId === selectedTrackId);
            if (track) {
                return track;
            }
        }

        return null;
    }, [activeCanvas, selectedTrackId]);

    const selectedTrackContext = useMemo(() => {
        if (!activeCanvas || !selectedTrackId) {
            return null;
        }

        for (const panel of activeCanvas.panels) {
            const index = panel.tracks.findIndex((item) => item.trackId === selectedTrackId);
            if (index >= 0) {
                return {
                    panelId: panel.panelId,
                    index,
                    track: panel.tracks[index],
                };
            }
        }

        return null;
    }, [activeCanvas, selectedTrackId]);

    const selectedCurveContext = useMemo(() => {
        if (!activeCanvas || !selectedCurveInstanceId) {
            return null;
        }

        for (const panel of activeCanvas.panels) {
            for (const track of panel.tracks) {
                const curve = track.curves.find((item) => item.instanceId === selectedCurveInstanceId);
                if (curve) {
                    return { panelId: panel.panelId, track, curve };
                }
            }
        }

        return null;
    }, [activeCanvas, selectedCurveInstanceId]);

    const selectedCurveContexts = useMemo(() => {
        if (!activeCanvas || selectedCurveInstanceIds.length === 0) {
            return [] as Array<{ panelId: string; trackId: string; curve: CurveOnTrack }>;
        }
        const contexts: Array<{ panelId: string; trackId: string; curve: CurveOnTrack }> = [];
        activeCanvas.panels.forEach((panel) => {
            panel.tracks.forEach((track) => {
                track.curves.forEach((curve) => {
                    if (selectedCurveInstanceIds.includes(curve.instanceId)) {
                        contexts.push({ panelId: panel.panelId, trackId: track.trackId, curve });
                    }
                });
            });
        });
        return contexts;
    }, [activeCanvas, selectedCurveInstanceIds]);

    const selectedCurvePairForBetween = useMemo(() => {
        if (selectedCurveContexts.length < 2) {
            return null;
        }
        const grouped = new Map<string, Array<{ panelId: string; trackId: string; curve: CurveOnTrack }>>();
        selectedCurveContexts.forEach((context) => {
            const key = `${context.panelId}:${context.trackId}`;
            if (!grouped.has(key)) {
                grouped.set(key, []);
            }
            grouped.get(key)?.push(context);
        });
        for (const group of grouped.values()) {
            if (group.length >= 2) {
                return group.slice(0, 2);
            }
        }
        return null;
    }, [selectedCurveContexts]);

    const nextCanvasName = useMemo(() => {
        const usedIndexes = canvases
            .map((canvas) => {
                const match = canvas.name.match(/^Well Canvas (\d+)$/);
                return match ? Number.parseInt(match[1], 10) : 0;
            })
            .filter((index) => index > 0);

        const nextIndex = usedIndexes.length > 0 ? Math.max(...usedIndexes) + 1 : 1;
        return `Well Canvas ${nextIndex}`;
    }, [canvases]);

    const primaryWellId = useMemo(() => {
        if (activeWellId) {
            return activeWellId;
        }

        if (!activeCanvas) {
            return null;
        }

        for (const panel of activeCanvas.panels) {
            for (const track of panel.tracks) {
                const curve = track.curves[0];
                if (curve) {
                    return curve.wellId;
                }
            }
        }

        return null;
    }, [activeCanvas, activeWellId]);

    const plottedDepthRange = useMemo(() => {
        if (!activeCanvas) {
            return null;
        }

        let minDepth = Number.POSITIVE_INFINITY;
        let maxDepth = Number.NEGATIVE_INFINITY;

        activeCanvas.panels.forEach((panel) => {
            panel.tracks.forEach((track) => {
                track.curves.forEach((curve) => {
                    const data = curveDataMapRef.current.get(curve.curveId);
                    if (!data) {
                        return;
                    }

                    if (Number.isFinite(data.depthFrom) && Number.isFinite(data.depthTo) && data.depthFrom <= data.depthTo) {
                        minDepth = Math.min(minDepth, data.depthFrom);
                        maxDepth = Math.max(maxDepth, data.depthTo);
                        return;
                    }

                    for (let index = 0; index < data.depth.length; index += 1) {
                        const depth = data.depth[index];
                        if (!Number.isFinite(depth)) {
                            continue;
                        }
                        minDepth = Math.min(minDepth, depth);
                        maxDepth = Math.max(maxDepth, depth);
                    }
                });
            });
        });

        if (!Number.isFinite(minDepth) || !Number.isFinite(maxDepth)) {
            return null;
        }

        if (minDepth === maxDepth) {
            return { depthFrom: minDepth - 1, depthTo: maxDepth + 1 };
        }

        return { depthFrom: minDepth, depthTo: maxDepth };
    }, [activeCanvas, curveDataVersion]);

    const activeDepthRange = plottedDepthRange
        ?? (primaryWellId ? wellDepthRangeByWellRef.current[primaryWellId] ?? null : null);
    const primaryWellName = useMemo(() => {
        if (activeCanvas && activeWellId) {
            for (const panel of activeCanvas.panels) {
                for (const track of panel.tracks) {
                    const curve = track.curves.find((item) => item.wellId === activeWellId);
                    if (curve) {
                        return curve.wellName;
                    }
                }
            }
        }
        return null;
    }, [activeCanvas, activeWellId]);

    const requiredCurveRefs = useMemo(() => {
        if (!activeCanvas) {
            return [] as Array<{ curveId: string; wellId: string }>;
        }

        const refs = new Map<string, { curveId: string; wellId: string }>();
        activeCanvas.panels.forEach((panel) => {
            panel.tracks.forEach((track) => {
                track.curves.forEach((curve) => {
                    refs.set(curve.curveId, { curveId: curve.curveId, wellId: curve.wellId });
                });
            });
        });

        return Array.from(refs.values()).sort((left, right) => left.curveId.localeCompare(right.curveId));
    }, [activeCanvas]);

    const requiredCurveKey = useMemo(
        () => requiredCurveRefs.map((ref) => `${ref.wellId}:${ref.curveId}`).join('|'),
        [requiredCurveRefs],
    );

    useEffect(() => {
        requiredCurveRefsRef.current = requiredCurveRefs;
    }, [requiredCurveKey, requiredCurveRefs]);

    const tooltipValues = useMemo(() => {
        if (!activeCanvas || cursorDepth === null || !crosshairEnabled) {
            return [];
        }

        const values: Array<{ instanceId: string; curveName: string; value: number | null; unit?: string; color: string }> = [];
        const seenCurves = new Set<string>();
        activeCanvas.panels.forEach((panel) => {
            panel.tracks.forEach((track) => {
                track.curves.forEach((curve) => {
                    if (!curve.visible) {
                        return;
                    }

                    if (seenCurves.has(curve.curveId)) {
                        return;
                    }

                    const data = curveDataMapRef.current.get(curve.curveId);
                    if (!data || data.depth.length === 0) {
                        return;
                    }

                    const index = findNearestDepth(data.depth, cursorDepth);
                    seenCurves.add(curve.curveId);
                    values.push({
                        instanceId: curve.instanceId,
                        curveName: curve.curveName,
                        value: index >= 0 ? data.value[index] ?? null : null,
                        unit: curve.unit ?? data.unit,
                        color: curve.color,
                    });
                });
            });
        });

        return values;
    }, [activeCanvas, cursorDepth, curveDataVersion, crosshairEnabled]);

    useEffect(() => {
        if (!surfaceRef.current) {
            return;
        }

        const observer = new ResizeObserver((entries) => {
            const entry = entries[0];
            if (!entry) {
                return;
            }

            setSurfaceSize({
                width: entry.contentRect.width,
                height: entry.contentRect.height,
            });
        });

        observer.observe(surfaceRef.current);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        const handleClick = () => setCanvasContextMenu(null);
        document.addEventListener('click', handleClick);
        return () => document.removeEventListener('click', handleClick);
    }, []);

    useEffect(() => {
        curveDataMapRef.current = new Map();
        curveMetadataByWellRef.current = {};
        wellDepthRangeByWellRef.current = {};
        requiredCurveRefsRef.current = [];
        missingCurveIdsRef.current.clear();
        setCursorPosition(null);
        setCurveDataVersion((version) => version + 1);
        setLoading(false);
        setError(null);
        setIsJumpDepthOpen(false);
        setJumpDepthDraft('');
    }, [currentProjectPath]);

    useEffect(() => {
        if (!containerRef.current) {
            return;
        }

        const engine = new CanvasEngine(containerRef.current, {
            onCurveSelect: (instanceId, subItem, additive) => {
                const state = useCanvasStore.getState();
                const shouldAdd =
                    !!additive
                    || (pendingAdditiveSelectRef.current && instanceId !== null);
                pendingAdditiveSelectRef.current = !!additive;
                state.selectCurve(instanceId, subItem as any, shouldAdd);
                if (instanceId) {
                    state.openPropertiesPanel();
                } else {
                    pendingAdditiveSelectRef.current = false;
                }
            },
            onTrackSelect: (trackId) => {
                const state = useCanvasStore.getState();
                state.selectTrack(trackId);
                if (trackId) {
                    state.openPropertiesPanel();
                }
                pendingAdditiveSelectRef.current = false;
            },
            onViewportChange: (panelId, viewport) => {
                const state = useCanvasStore.getState();
                if (state.activeCanvasId) {
                    state.updatePanelViewport(state.activeCanvasId, panelId, viewport);
                }
            },
            onCursorDepthChange: (depth) => useCanvasStore.getState().setCursorDepth(depth),
            onCursorPositionChange: setCursorPosition,
        });

        engineRef.current = engine;
        return () => {
            engine.destroy();
            engineRef.current = null;
        };
    }, []);

    useEffect(() => {
        if (engineRef.current && activeTheme) {
            engineRef.current.setTheme(activeTheme);
        }
    }, [activeTheme]);

    // Load formation tops when active well changes
    useEffect(() => {
        if (!engineRef.current || !activeWellId) {
            return;
        }

        let mounted = true;
        formationTopsApi.getFormationTops(activeWellId).then((response) => {
            if (mounted && engineRef.current) {
                const tops = (response.formation_tops ?? []).map((top) => ({
                    top_id: '',
                    formation_name: top.formation_name,
                    top_depth_md: top.depth,
                    base_depth_md: null,
                    group_name: null,
                    lithology: null,
                    confidence: 'medium' as const,
                    method: null,
                    notes: null,
                    interpretation_date: new Date().toISOString().split('T')[0],
                }));
                engineRef.current.setFormationTops(tops);
            }
        }).catch((err) => {
            console.error('Failed to load formation tops:', err);
        });

        return () => {
            mounted = false;
        };
    }, [activeWellId]);

    useEffect(() => {
        const view = engineRef.current?.getView();
        if (!view) {
            return;
        }

        const handlePointerDown = (event: PointerEvent) => {
            if (event.button !== 0) {
                return;
            }
            if (!event.ctrlKey && !event.metaKey) {
                return;
            }
            if (!activeCanvas) {
                return;
            }
            const rect = view.getBoundingClientRect();
            const localX = event.clientX - rect.left + (scrollRef.current?.scrollLeft ?? 0);
            const localY = event.clientY - rect.top;

            if (localY > HEADER_HEIGHT || localX < DEPTH_TRACK_WIDTH) {
                return;
            }

            const track = engineRef.current?.getTrackAtX(localX);
            if (!track) {
                return;
            }

            const owningPanel = activeCanvas.panels.find((panel) => panel.tracks.some((item) => item.trackId === track.trackId));
            const startIndex = owningPanel?.tracks.findIndex((item) => item.trackId === track.trackId) ?? -1;
            if (!owningPanel || startIndex < 0) {
                return;
            }

            trackDragRef.current = { panelId: owningPanel.panelId, trackId: track.trackId, startIndex, startX: event.clientX, hasMoved: false };
            setIsDraggingTrack(true);
        };

        view.addEventListener('pointerdown', handlePointerDown);
        return () => view.removeEventListener('pointerdown', handlePointerDown);
    }, [activeCanvas, trackLayout.items]);

    useEffect(() => {
        engineRef.current?.setCrosshairEnabled(crosshairEnabled);
    }, [crosshairEnabled]);

    useEffect(() => {
        if (!activeCanvasId) {
            return;
        }

        if (requiredCurveRefsRef.current.length === 0) {
            curveDataMapRef.current = new Map();
            missingCurveIdsRef.current.clear();
            setCurveDataVersion((version) => version + 1);
            return;
        }

        const loadCurveData = async () => {
            setLoading(true);
            setError(null);

            try {
                const curveRefs = requiredCurveRefsRef.current;
                const wellIds = [...new Set(curveRefs.map((curve) => curve.wellId))];
                const missingWellIds: string[] = [];
                await Promise.all(wellIds.map(async (wellId) => {
                    try {
                        if (curveMetadataByWellRef.current[wellId]) {
                            if (!wellDepthRangeByWellRef.current[wellId]) {
                                const depthPayload = await fetchBackendJson<DepthRangeResponse>(`/wells/${wellId}/depth-range`);
                                wellDepthRangeByWellRef.current[wellId] = {
                                    depthFrom: depthPayload.depth_from,
                                    depthTo: depthPayload.depth_to,
                                };
                            }
                            return;
                        }

                        const [curvesPayload, depthPayload] = await Promise.all([
                            fetchBackendJson<CurveMetadata[]>(`/curves?well_id=${wellId}`),
                            fetchBackendJson<DepthRangeResponse>(`/wells/${wellId}/depth-range`),
                        ]);

                        curveMetadataByWellRef.current[wellId] = curvesPayload;
                        wellDepthRangeByWellRef.current[wellId] = {
                            depthFrom: depthPayload.depth_from,
                            depthTo: depthPayload.depth_to,
                        };
                    } catch (error) {
                        if (error instanceof BackendRequestError && error.status === 404) {
                            missingWellIds.push(wellId);
                            delete curveMetadataByWellRef.current[wellId];
                            delete wellDepthRangeByWellRef.current[wellId];
                            return;
                        }
                        throw error;
                    }
                }));

                if (missingWellIds.length > 0) {
                    removeMissingWellsFromCanvas(missingWellIds);
                }

                const validCurveKeys = new Set<string>();
                wellIds.forEach((wellId) => {
                    if (missingWellIds.includes(wellId)) {
                        return;
                    }

                    const curves = curveMetadataByWellRef.current[wellId] ?? [];
                    curves.forEach((curve) => {
                        validCurveKeys.add(`${wellId}:${curve.curve_id}`);
                    });
                });

                const catalogMissingCurveIds = curveRefs
                    .filter(({ wellId, curveId }) => !validCurveKeys.has(`${wellId}:${curveId}`))
                    .map((ref) => ref.curveId);
                if (catalogMissingCurveIds.length > 0) {
                    removeMissingCurvesFromCanvas(catalogMissingCurveIds);
                }

                const missingCurveIds: string[] = [];
                const missingWellIdSet = new Set(missingWellIds);
                const curveRefsToLoad = curveRefs.filter(
                    ({ curveId, wellId }) => !missingWellIdSet.has(wellId) && validCurveKeys.has(`${wellId}:${curveId}`),
                );

                await Promise.all(curveRefsToLoad.map(async ({ curveId }) => {
                    if (curveDataMapRef.current.has(curveId) || missingCurveIdsRef.current.has(curveId)) {
                        return;
                    }

                    let payload: CurveDataResponse;
                    try {
                        payload = await fetchBackendJson<CurveDataResponse>(`/curve-data/${curveId}?max_points=20000`);
                    } catch (error) {
                        if (error instanceof BackendRequestError && error.status === 404) {
                            missingCurveIdsRef.current.add(curveId);
                            missingCurveIds.push(curveId);
                            return;
                        }
                        throw error;
                    }

                    curveDataMapRef.current.set(curveId, {
                        curveId: payload.curve_id,
                        curveName: payload.curve_name,
                        unit: payload.unit,
                        depthFrom: payload.depth_from,
                        depthTo: payload.depth_to,
                        depth: payload.depth,
                        value: payload.value,
                        qualityFlags: payload.quality_flags,
                        minValue: payload.min_value,
                        maxValue: payload.max_value,
                        nullCount: payload.null_count,
                        pointCount: payload.point_count,
                    });
                }));

                if (missingCurveIds.length > 0) {
                    removeMissingCurvesFromCanvas(missingCurveIds);
                    setError('Removed curves that are no longer present in this project');
                } else if (catalogMissingCurveIds.length > 0) {
                    setError('Removed stale curve references from this canvas');
                } else if (missingWellIds.length > 0) {
                    setError('Removed curves from wells that are no longer present in this project');
                }

                setCurveDataVersion((version) => version + 1);
            } catch (err: unknown) {
                setError(err instanceof Error ? err.message : 'Failed to load Well Canvas data');
            } finally {
                setLoading(false);
            }
        };

        void loadCurveData();
    }, [activeCanvasId, requiredCurveKey]);

    useEffect(() => {
        if (!engineRef.current) {
            return;
        }

        engineRef.current.setCanvas(
            activeCanvas,
            curveDataMapRef.current,
            activeDepthRange,
            selectedTrackId,
            selectedCurveInstanceId,
            selectedCurveInstanceIds,
            activeProject?.unit_system ?? null,
        );
    }, [
        activeCanvas,
        activeDepthRange,
        curveDataVersion,
        selectedTrackId,
        selectedCurveInstanceId,
        selectedCurveInstanceIds,
        activeProject?.unit_system,
    ]);

    useEffect(() => {
        if (!activeCanvasId || !activeCanvas) {
            return;
        }
        let maxOrder = 0;
        activeCanvas.panels.forEach((panel) => {
            panel.tracks.forEach((track) => {
                track.curves.forEach((curve) => {
                    if (!curve.fill || curve.fill.mode === 'none') {
                        return;
                    }
                    if (typeof curve.fill.order === 'number') {
                        maxOrder = Math.max(maxOrder, curve.fill.order);
                        return;
                    }
                    const nextOrder = resolveFillOrder(curve);
                    maxOrder = Math.max(maxOrder, nextOrder);
                    updateCurveProperties(activeCanvasId, panel.panelId, track.trackId, curve.instanceId, {
                        fill: {
                            ...curve.fill,
                            order: nextOrder,
                        },
                    });
                });
            });
        });
        fillOrderSeedRef.current = Math.max(fillOrderSeedRef.current, maxOrder + 1);
    }, [activeCanvasId, activeCanvas, updateCurveProperties]);

    useEffect(() => {
        engineRef.current?.setRenderingEnabled(isVisible);
    }, [isVisible]);

    useEffect(() => {
        engineRef.current?.setSelectedDepths(selectedDepths || [], selectionColor);
    }, [selectedDepths, selectionColor]);

    useEffect(() => {
        if (!activeCanvasId || !activeCanvas || cursorDepth === null) {
            if (linkedSelectionSignatureRef.current !== '') {
                useCanvasStore.getState().clearLinkedSelection();
                linkedSelectionSignatureRef.current = '';
            }
            return;
        }

        const visibleCurveInstanceIds = activeCanvas.panels.flatMap((panel) =>
            panel.tracks.flatMap((track) =>
                track.curves.filter((curve) => curve.visible).map((curve) => curve.instanceId),
            ),
        );
        const selectionDepth = Number(cursorDepth.toFixed(2));
        const signature = `${activeCanvasId}|${selectionDepth}|${visibleCurveInstanceIds.join(',')}`;
        if (signature === linkedSelectionSignatureRef.current) {
            return;
        }

        linkedSelectionSignatureRef.current = signature;
        useCanvasStore.getState().setLinkedSelection({
            sourceCanvasId: activeCanvasId,
            depthFrom: selectionDepth,
            depthTo: selectionDepth,
            curveInstanceIds: visibleCurveInstanceIds,
        });
    }, [
        activeCanvas,
        activeCanvasId,
        cursorDepth,
    ]);

    const handleCreateCanvas = (templateId: CanvasLayoutTemplateId) => {
        if (templateId === 'empty') {
            const canvasId = createCanvas(nextCanvasName);
            setActiveCanvas(canvasId);
            return;
        }

        if (!primaryWellId) {
            setError('Open a well before creating a template canvas');
            return;
        }

        const effectiveWellName = primaryWellName ?? 'Well';
        void createCanvasFromTemplate(templateId, primaryWellId, effectiveWellName)
            .then((canvasId) => {
                setActiveCanvas(canvasId);
                setError(null);
            })
            .catch((err: unknown) => {
                setError(err instanceof Error ? err.message : 'Failed to create template canvas');
            });
    };

    const updatePrimaryViewport = (depthFrom: number, depthTo: number) => {
        if (!activeCanvas) {
            return;
        }

        const primaryPanel = activeCanvas.panels[0];
        if (!primaryPanel) {
            return;
        }

        updatePanelViewport(activeCanvas.canvasId, primaryPanel.panelId, {
            depthFrom,
            depthTo,
        });
    };

    useEffect(() => {
        if (!activeCanvas || !activeCanvasId || !plottedDepthRange) {
            return;
        }

        const currentFrom = activeCanvas.masterViewport.depthFrom;
        const currentTo = activeCanvas.masterViewport.depthTo;
        const fullFrom = plottedDepthRange.depthFrom;
        const fullTo = plottedDepthRange.depthTo;
        const fullSpan = Math.max(fullTo - fullFrom, 1);
        const currentSpan = Math.max(currentTo - currentFrom, 1);
        const nextSpan = Math.min(currentSpan, fullSpan);

        if (
            currentFrom < fullFrom
            || currentTo > fullTo
            || !Number.isFinite(currentFrom)
            || !Number.isFinite(currentTo)
        ) {
            const maxDepthFrom = Math.max(fullFrom, fullTo - nextSpan);
            const nextFrom = Math.min(Math.max(currentFrom, fullFrom), maxDepthFrom);
            updatePrimaryViewport(nextFrom, nextFrom + nextSpan);
        }
    }, [activeCanvas, activeCanvasId, plottedDepthRange]);

    const removeMissingCurvesFromCanvas = (missingCurveIds: string[]) => {
        if (!activeCanvas || missingCurveIds.length === 0) {
            return;
        }

        const missingCurveIdSet = new Set(missingCurveIds);
        activeCanvas.panels.forEach((panel) => {
            panel.tracks.forEach((track) => {
                track.curves.forEach((curve) => {
                    if (missingCurveIdSet.has(curve.curveId)) {
                        removeCurveFromTrack(activeCanvas.canvasId, panel.panelId, track.trackId, curve.instanceId);
                    }
                });
            });
        });
    };

    const removeMissingWellsFromCanvas = (missingWellIds: string[]) => {
        if (!activeCanvas || missingWellIds.length === 0) {
            return;
        }

        const missingWellIdSet = new Set(missingWellIds);
        activeCanvas.panels.forEach((panel) => {
            panel.tracks.forEach((track) => {
                track.curves.forEach((curve) => {
                    if (missingWellIdSet.has(curve.wellId)) {
                        removeCurveFromTrack(activeCanvas.canvasId, panel.panelId, track.trackId, curve.instanceId);
                    }
                });
            });
        });
    };

    const fetchCurveMetadata = async (payload: CurveDragPayload): Promise<CurveMetadata> => {
        const cachedCurves = curveMetadataByWellRef.current[payload.wellId];
        if (cachedCurves) {
            const curve = cachedCurves.find((item) => item.curve_id === payload.curveId);
            if (curve) {
                return curve;
            }
        }

        const curves = await fetchBackendJson<CurveMetadata[]>(`/curves?well_id=${payload.wellId}`);
        curveMetadataByWellRef.current[payload.wellId] = curves;
        const curve = curves.find((item) => item.curve_id === payload.curveId);

        if (!curve) {
            throw new Error(`${payload.curveName} is not available for this well`);
        }

        return curve;
    };

    const handleDropCurve = async (payload: CurveDragPayload, dropX: number) => {
        setActiveWell(payload.wellId, payload.wellName);

        let canvas = activeCanvas;
        let canvasId = canvas?.canvasId ?? null;
        if (!canvas) {
            canvasId = createCanvas(nextCanvasName);
            setActiveCanvas(canvasId);
        }

        if (canvasId) {
            canvas = useCanvasStore.getState().canvases.find((item) => item.canvasId === canvasId) ?? null;
        }

        if (!canvas) {
            throw new Error('Could not open a Well Canvas');
        }

        const primaryPanel = canvas.panels[0];
        if (!primaryPanel) {
            throw new Error('Well Canvas is missing its primary panel');
        }

        const curveMetadata = await fetchCurveMetadata(payload);
        const dropTarget = engineRef.current?.getDropTargetAtX(dropX) ?? null;
        let targetPanelId = dropTarget?.panelId ?? primaryPanel.panelId;
        let targetTrackId = dropTarget?.type === 'track' ? dropTarget.trackId : null;
        let insertIndex: number | undefined;

        if (dropTarget?.type === 'track') {
            const dropPanel = canvas.panels.find((panel) => panel.panelId === dropTarget.panelId);
            const dropTrack = dropPanel?.tracks.find((track) => track.trackId === dropTarget.trackId);
            if (dropTrack?.trackType === 'depth') {
                targetTrackId = null;
                const trackIndex = dropPanel?.tracks.findIndex((track) => track.trackId === dropTarget.trackId) ?? -1;
                if (trackIndex >= 0) {
                    insertIndex = trackIndex + 1;
                }
            }
        }

        if (!targetTrackId) {
            if (insertIndex === undefined && dropTarget?.type === 'insert') {
                insertIndex = dropTarget.insertIndex;
            }
            targetTrackId = addTrack(canvas.canvasId, targetPanelId, insertIndex);

            if (!targetTrackId && targetPanelId !== primaryPanel.panelId) {
                targetPanelId = primaryPanel.panelId;
                targetTrackId = addTrack(canvas.canvasId, targetPanelId);
            }
        }

        if (!targetTrackId) {
            throw new Error('Could not determine a target track');
        }

        const displayDefaults = curveMetadata.display_defaults ?? {
            color_hex: '#6B7280',
            scale_min: null,
            scale_max: null,
            scale_type: 'linear' as const,
            scale_reversed: false,
        };

        const curveOnTrack: Omit<CurveOnTrack, 'instanceId'> = {
            curveId: payload.curveId,
            curveName: payload.curveName,
            wellId: payload.wellId,
            wellName: payload.wellName,
            color: displayDefaults.color_hex,
            lineWidth: 2,
            opacity: 1,
            scaleMin: displayDefaults.scale_min ?? 0,
            scaleMax: displayDefaults.scale_max ?? 1,
            scaleType: displayDefaults.scale_type,
            scaleReversed: displayDefaults.scale_reversed,
            visible: true,
            unit: curveMetadata.unit || payload.unit,
        };

        addCurveToTrack(canvas.canvasId, targetPanelId, targetTrackId, curveOnTrack);
    };

    const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
        if (!event.dataTransfer.types.includes(CURVE_DRAG_MIME)) {
            return;
        }

        event.preventDefault();
        setIsDragOver(true);
    };

    const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
            return;
        }
        setIsDragOver(false);
    };

    const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        setIsDragOver(false);
        const rawPayload = event.dataTransfer.getData(CURVE_DRAG_MIME);
        if (!rawPayload) {
            return;
        }

        try {
            const payload = JSON.parse(rawPayload) as CurveDragPayload;
            const surfaceRect = surfaceRef.current?.getBoundingClientRect();
            const scrollLeft = scrollRef.current?.scrollLeft ?? 0;
            const localX = surfaceRect ? event.clientX - surfaceRect.left + scrollLeft : event.clientX;
            void handleDropCurve(payload, localX).catch((err: unknown) => {
                setError(err instanceof Error ? err.message : 'Failed to add curve to Well Canvas');
            });
        } catch (err) {
            setError('Could not read the dropped curve');
        }
    };

    const handleCanvasContextMenu = (event: React.MouseEvent<HTMLDivElement>) => {
        event.preventDefault();
        const isRightClick = event.button === 2 || event.buttons === 2;
        if (!isRightClick || event.ctrlKey || event.metaKey || event.shiftKey) {
            return;
        }
        const surfaceRect = surfaceRef.current?.getBoundingClientRect();
        const scrollLeft = scrollRef.current?.scrollLeft ?? 0;
        const localX = surfaceRect ? event.clientX - surfaceRect.left + scrollLeft : event.clientX;
        const dropTarget = engineRef.current?.getDropTargetAtX(localX) ?? null;
        setCanvasContextMenu({ x: event.clientX, y: event.clientY, localX, dropTarget });
    };

    const clearCanvasContextMenu = () => setCanvasContextMenu(null);

    const moveSelectedTrack = (direction: -1 | 1) => {
        if (!activeCanvas || !activeCanvasId || !selectedTrackContext) {
            return;
        }
        const targetIndex = selectedTrackContext.index + direction;
        const panel = activeCanvas.panels.find((item) => item.panelId === selectedTrackContext.panelId);
        const panelTrackCount = panel ? panel.tracks.length : 0;
        if (targetIndex < 0 || targetIndex >= panelTrackCount) {
            return;
        }
        reorderTrack(activeCanvasId, selectedTrackContext.panelId, selectedTrackContext.index, targetIndex);
    };

    const mixHex = (left: string, right: string, weight = 0.5) => {
        const normalize = (value: string) => value.replace('#', '').padStart(6, '0').slice(0, 6);
        const leftHex = normalize(left);
        const rightHex = normalize(right);
        const l = {
            r: Number.parseInt(leftHex.slice(0, 2), 16),
            g: Number.parseInt(leftHex.slice(2, 4), 16),
            b: Number.parseInt(leftHex.slice(4, 6), 16),
        };
        const r = {
            r: Number.parseInt(rightHex.slice(0, 2), 16),
            g: Number.parseInt(rightHex.slice(2, 4), 16),
            b: Number.parseInt(rightHex.slice(4, 6), 16),
        };
        const blend = (a: number, b: number) => Math.round(a * (1 - weight) + b * weight);
        const toHex = (value: number) => value.toString(16).padStart(2, '0');
        return `#${toHex(blend(l.r, r.r))}${toHex(blend(l.g, r.g))}${toHex(blend(l.b, r.b))}`;
    };

    const resolveReferenceValue = (curve: CurveOnTrack) => {
        if (Number.isFinite(curve.fill?.referenceValue ?? NaN)) {
            return curve.fill?.referenceValue as number;
        }
        const zeroInRange = curve.scaleMin <= 0 && curve.scaleMax >= 0;
        return zeroInRange
            ? 0
            : curve.scaleMin + (curve.scaleMax - curve.scaleMin) / 2;
    };

    const computeCurveMedian = (curve: CurveOnTrack) => {
        const data = curveDataMapRef.current.get(curve.curveId);
        if (!data || data.value.length === 0) {
            return null;
        }
        const values: number[] = [];
        const total = data.value.length;
        const step = total > 4000 ? Math.ceil(total / 4000) : 1;
        for (let i = 0; i < total; i += step) {
            const value = data.value[i];
            if (
                value === null
                || value === undefined
                || Number.isNaN(value)
                || value === -9999
                || value === -999.25
            ) {
                continue;
            }
            values.push(value);
        }
        if (values.length === 0) {
            return null;
        }
        values.sort((a, b) => a - b);
        const mid = Math.floor(values.length / 2);
        if (values.length % 2 === 0) {
            return (values[mid - 1] + values[mid]) / 2;
        }
        return values[mid];
    };

    const resolveReferenceFillDefaults = (curve: CurveOnTrack) => {
        const fallbackNegative = mixHex(curve.color, '#0F172A', 0.6);
        return {
            color: curve.fill?.color ?? curve.color,
            positiveColor: curve.fill?.positiveColor ?? curve.color,
            negativeColor: curve.fill?.negativeColor ?? fallbackNegative,
            opacity: curve.fill?.opacity ?? 0.2,
        };
    };

    const resolveFillOrder = (curve: CurveOnTrack) => (
        curve.fill?.order ?? fillOrderSeedRef.current++
    );

    const applyReferenceBaseline = (context: { panelId: string; trackId: string; curve: CurveOnTrack }) => {
        if (!activeCanvasId) {
            return;
        }
        const medianValue = computeCurveMedian(context.curve);
        const referenceValue = medianValue ?? resolveReferenceValue(context.curve);
        const fillDefaults = resolveReferenceFillDefaults(context.curve);
        updateCurveProperties(activeCanvasId, context.panelId, context.trackId, context.curve.instanceId, {
            fill: {
                mode: 'reference',
                referenceValue,
                ...fillDefaults,
                order: resolveFillOrder(context.curve),
            },
        });
    };

    const zoomWithFactor = (factor: number) => {
        if (!activeCanvas) {
            return;
        }
        const visibleSpan = activeCanvas.masterViewport.depthTo - activeCanvas.masterViewport.depthFrom;
        const fullDepthFrom = activeDepthRange?.depthFrom ?? activeCanvas.masterViewport.depthFrom;
        const fullDepthTo = activeDepthRange?.depthTo ?? activeCanvas.masterViewport.depthTo;
        const fullSpan = fullDepthTo - fullDepthFrom;
        const nextSpan = Math.min(Math.max(visibleSpan * factor, 10), fullSpan);
        const center = activeCanvas.masterViewport.depthFrom + visibleSpan / 2;
        let nextFrom = center - nextSpan / 2;
        nextFrom = Math.max(fullDepthFrom, Math.min(nextFrom, fullDepthTo - nextSpan));
        updatePrimaryViewport(nextFrom, nextFrom + nextSpan);
    };

    const applyCurveFill = (
        context: { panelId: string; trackId: string; curve: CurveOnTrack },
        mode: 'left' | 'right' | 'reference' | 'none',
    ) => {
        if (!activeCanvasId) {
            return;
        }
        const referenceValue = mode === 'reference' ? resolveReferenceValue(context.curve) : undefined;
        const fillDefaults = resolveReferenceFillDefaults(context.curve);
        updateCurveProperties(activeCanvasId, context.panelId, context.trackId, context.curve.instanceId, {
            fill: mode === 'none'
                ? { mode: 'none' }
                : {
                    mode,
                    referenceValue,
                    ...fillDefaults,
                    order: resolveFillOrder(context.curve),
                },
        });
    };

    const applyBetweenFill = (contexts: Array<{ panelId: string; trackId: string; curve: CurveOnTrack }>) => {
        if (!activeCanvasId || contexts.length < 2) {
            return;
        }
        const [primary, secondary] = contexts;
        if (primary.trackId !== secondary.trackId) {
            setError('Curves must be on the same track to shade between them.');
            return;
        }
        updateCurveProperties(activeCanvasId, primary.panelId, primary.trackId, primary.curve.instanceId, {
            fill: {
                mode: 'between',
                targetCurveId: secondary.curve.instanceId,
                color: primary.curve.color,
                positiveColor: primary.curve.color,
                negativeColor: secondary.curve.color,
                opacity: primary.curve.fill?.opacity ?? 0.2,
                order: resolveFillOrder(primary.curve),
            },
        });
    };

    const pixelToCurveValue = (x: number, curve: CurveOnTrack, trackWidth: number) => {
        let normalized = Math.max(0, Math.min(1, x / trackWidth));
        if (curve.scaleReversed) {
            normalized = 1 - normalized;
        }
        if (curve.scaleType === 'log') {
            const logMin = Math.log10(Math.max(curve.scaleMin, 1e-6));
            const logMax = Math.log10(Math.max(curve.scaleMax, 1e-6));
            const logValue = logMin + normalized * (logMax - logMin);
            return Math.pow(10, logValue);
        }
        return curve.scaleMin + normalized * (curve.scaleMax - curve.scaleMin);
    };

    const handleResizeStart = (panelId: string, trackId: string, event: React.MouseEvent<HTMLDivElement>) => {
        if (!activeCanvasId) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        const panel = activeCanvas?.panels.find((item) => item.panelId === panelId);
        const track = panel?.tracks.find((item) => item.trackId === trackId);
        if (!track) {
            return;
        }
        trackResizeRef.current = {
            panelId,
            trackId,
            startX: event.clientX,
            startWidth: track.width,
        };
        setIsResizingTrack(true);
    };


    const submitJumpToDepth = () => {
        if (!activeCanvas) {
            return;
        }

        const visibleSpan = activeCanvas.masterViewport.depthTo - activeCanvas.masterViewport.depthFrom;
        const fullDepthFrom = activeDepthRange?.depthFrom ?? activeCanvas.masterViewport.depthFrom;
        const fullDepthTo = activeDepthRange?.depthTo ?? activeCanvas.masterViewport.depthTo;
        const targetDepth = Number.parseFloat(jumpDepthDraft);

        if (!Number.isFinite(targetDepth)) {
            setError('Depth must be a valid number');
            return;
        }

        const maxDepthFrom = Math.max(fullDepthFrom, fullDepthTo - visibleSpan);
        const nextFrom = Math.min(Math.max(targetDepth - visibleSpan / 2, fullDepthFrom), maxDepthFrom);
        updatePrimaryViewport(nextFrom, nextFrom + visibleSpan);
        setIsJumpDepthOpen(false);
    };

    const handleCanvasKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
        if (!activeCanvas) {
            return;
        }

        const target = event.target as HTMLElement;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
            return;
        }

        const primaryPanel = activeCanvas.panels[0];
        const visibleSpan = activeCanvas.masterViewport.depthTo - activeCanvas.masterViewport.depthFrom;
        const fullDepthFrom = activeDepthRange?.depthFrom ?? activeCanvas.masterViewport.depthFrom;
        const fullDepthTo = activeDepthRange?.depthTo ?? activeCanvas.masterViewport.depthTo;
        const fullSpan = fullDepthTo - fullDepthFrom;
        const scrollIncrement = Math.max(1, visibleSpan * 0.05);

        const scrollByDepth = (delta: number) => {
            const maxDepthFrom = Math.max(fullDepthFrom, fullDepthTo - visibleSpan);
            const nextFrom = Math.min(Math.max(activeCanvas.masterViewport.depthFrom + delta, fullDepthFrom), maxDepthFrom);
            updatePrimaryViewport(nextFrom, nextFrom + visibleSpan);
        };

        const cycleTrackSelection = (direction: -1 | 1) => {
            const tracks = activeCanvas.panels.flatMap((panel) => panel.tracks);
            if (tracks.length === 0) {
                return;
            }

            const currentIndex = tracks.findIndex((track) => track.trackId === selectedTrackId);
            const nextIndex = currentIndex === -1
                ? 0
                : (currentIndex + direction + tracks.length) % tracks.length;
            selectTrack(tracks[nextIndex].trackId);
        };

        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'n') {
            event.preventDefault();
            const canvasId = createCanvas(nextCanvasName);
            setActiveCanvas(canvasId);
            return;
        }

        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'd') {
            event.preventDefault();
            if (!selectedCurveContext || !activeCanvas) {
                return;
            }

            const { panelId, track, curve } = selectedCurveContext;
            const duplicateCurve: Omit<CurveOnTrack, 'instanceId'> = {
                curveId: curve.curveId,
                curveName: curve.curveName,
                wellId: curve.wellId,
                wellName: curve.wellName,
                color: curve.color,
                lineWidth: curve.lineWidth,
                opacity: curve.opacity,
                scaleMin: curve.scaleMin,
                scaleMax: curve.scaleMax,
                scaleType: curve.scaleType,
                scaleReversed: curve.scaleReversed,
                visible: curve.visible,
                unit: curve.unit,
            };
            addCurveToTrack(activeCanvas.canvasId, panelId, track.trackId, duplicateCurve);
            return;
        }

        if ((event.metaKey || event.ctrlKey) && event.key === 'Tab') {
            event.preventDefault();
            if (canvases.length <= 1 || !activeCanvasId) {
                return;
            }

            const activeIndex = canvases.findIndex((canvas) => canvas.canvasId === activeCanvasId);
            const nextIndex = activeIndex === -1 ? 0 : (activeIndex + 1) % canvases.length;
            setActiveCanvas(canvases[nextIndex].canvasId);
            return;
        }

        switch (event.key) {
        case 'Escape':
            event.preventDefault();
            setIsJumpDepthOpen(false);
            closePropertiesPanel();
            selectCurve(null);
            selectTrack(null);
            pendingAdditiveSelectRef.current = false;
            break;
        case 'Home':
            event.preventDefault();
            updatePrimaryViewport(fullDepthFrom, fullDepthFrom + visibleSpan);
            break;
        case 'End':
            event.preventDefault();
            updatePrimaryViewport(fullDepthTo - visibleSpan, fullDepthTo);
            break;
        case '0':
            event.preventDefault();
            updatePrimaryViewport(fullDepthFrom, fullDepthTo);
            break;
        case '+':
        case '=': {
            event.preventDefault();
            const nextSpan = Math.max(visibleSpan * 0.8, 10);
            const center = activeCanvas.masterViewport.depthFrom + visibleSpan / 2;
            updatePrimaryViewport(center - nextSpan / 2, center + nextSpan / 2);
            break;
        }
        case '-': {
            event.preventDefault();
            const nextSpan = Math.min(visibleSpan * 1.25, fullSpan);
            const center = activeCanvas.masterViewport.depthFrom + visibleSpan / 2;
            const nextFrom = Math.max(fullDepthFrom, center - nextSpan / 2);
            updatePrimaryViewport(nextFrom, Math.min(fullDepthTo, nextFrom + nextSpan));
            break;
        }
        case 'g':
        case 'G': {
            event.preventDefault();
            setJumpDepthDraft(
                cursorDepth !== null
                    ? cursorDepth.toFixed(2)
                    : activeCanvas.masterViewport.depthFrom.toFixed(2),
            );
            setIsJumpDepthOpen(true);
            break;
        }
        case 't':
        case 'T':
            event.preventDefault();
            if (primaryPanel) {
                addTrack(activeCanvas.canvasId, primaryPanel.panelId);
            }
            break;
        case 'Delete':
        case 'Backspace':
            if ((event.target as HTMLElement).tagName === 'INPUT') {
                return;
            }
            event.preventDefault();
            if (selectedCurveContext) {
                if (selectedCurveSubItem === 'shading') {
                    applyCurveFill({
                        panelId: selectedCurveContext.panelId,
                        trackId: selectedCurveContext.track.trackId,
                        curve: selectedCurveContext.curve,
                    }, 'none');
                    return;
                }
                removeCurveFromTrack(
                    activeCanvas.canvasId,
                    selectedCurveContext.panelId,
                    selectedCurveContext.track.trackId,
                    selectedCurveContext.curve.instanceId,
                );
            } else if (selectedTrack) {
                const owningPanel = activeCanvas.panels.find((panel) => panel.tracks.some((track) => track.trackId === selectedTrack.trackId));
                if (owningPanel) {
                    removeTrack(activeCanvas.canvasId, owningPanel.panelId, selectedTrack.trackId);
                }
            }
            break;
        case 'ArrowLeft':
            event.preventDefault();
            cycleTrackSelection(-1);
            break;
        case 'ArrowRight':
            event.preventDefault();
            cycleTrackSelection(1);
            break;
        case 'ArrowUp':
            event.preventDefault();
            if (selectedCurveContext && activeCanvasId) {
                useCanvasStore.getState().reorderCurveOnTrack(
                    activeCanvasId,
                    selectedCurveContext.panelId,
                    selectedCurveContext.track.trackId,
                    selectedCurveContext.curve.instanceId,
                    -1,
                );
            } else {
                scrollByDepth(-scrollIncrement);
            }
            break;
        case 'ArrowDown':
            event.preventDefault();
            if (selectedCurveContext && activeCanvasId) {
                useCanvasStore.getState().reorderCurveOnTrack(
                    activeCanvasId,
                    selectedCurveContext.panelId,
                    selectedCurveContext.track.trackId,
                    selectedCurveContext.curve.instanceId,
                    1,
                );
            } else {
                scrollByDepth(scrollIncrement);
            }
            break;
        default:
            break;
        }
    };

    useEffect(() => {
        if (!isResizingTrack) {
            return;
        }

        const handleMouseMove = (event: MouseEvent) => {
            const resizeState = trackResizeRef.current;
            if (!resizeState || !activeCanvasId) {
                return;
            }

            const delta = event.clientX - resizeState.startX;
            const nextWidth = Math.max(120, resizeState.startWidth + delta);
            updateTrackProperties(activeCanvasId, resizeState.panelId, resizeState.trackId, { width: nextWidth });
        };

        const handleMouseUp = () => {
            setIsResizingTrack(false);
            trackResizeRef.current = null;
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isResizingTrack, activeCanvasId, updateTrackProperties]);

    useEffect(() => {
        if (!isDraggingBaseline) {
            return;
        }

        const handleMouseMove = (event: MouseEvent) => {
            if (!activeCanvasId) {
                return;
            }
            const dragState = baselineDragRef.current;
            if (!dragState) {
                return;
            }

            const surfaceRect = surfaceRef.current?.getBoundingClientRect();
            if (!surfaceRect) {
                return;
            }
            const scrollLeft = scrollRef.current?.scrollLeft ?? 0;
            const localX = event.clientX - surfaceRect.left + scrollLeft;

            const targetTrack = trackLayout.items.find((item) => item.trackId === dragState.trackId);
            if (!targetTrack) {
                return;
            }
            const clampedX = Math.max(targetTrack.x, Math.min(localX, targetTrack.x + targetTrack.width));
            const value = pixelToCurveValue(clampedX - targetTrack.x, dragState.curve, targetTrack.width);
            const fillDefaults = resolveReferenceFillDefaults(dragState.curve);
            updateCurveProperties(activeCanvasId, dragState.panelId, dragState.trackId, dragState.curve.instanceId, {
                fill: {
                    mode: 'reference',
                    referenceValue: value,
                    ...fillDefaults,
                    order: resolveFillOrder(dragState.curve),
                },
            });
        };

        const handleMouseUp = () => {
            setIsDraggingBaseline(false);
            baselineDragRef.current = null;
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isDraggingBaseline, activeCanvasId, trackLayout.items, updateCurveProperties]);

    useEffect(() => {
        if (!isDraggingTrack) {
            return;
        }

        const handleMouseMove = (event: MouseEvent) => {
            if (!activeCanvas || !activeCanvasId) {
                return;
            }
            const dragState = trackDragRef.current;
            if (!dragState) {
                return;
            }

            if (!dragState.hasMoved && Math.abs(event.clientX - dragState.startX) < 6) {
                return;
            }
            dragState.hasMoved = true;

            const panel = activeCanvas.panels.find((item) => item.panelId === dragState.panelId);
            if (!panel) {
                return;
            }

            const scrollLeft = scrollRef.current?.scrollLeft ?? 0;
            const surfaceRect = surfaceRef.current?.getBoundingClientRect();
            const localX = surfaceRect ? event.clientX - surfaceRect.left + scrollLeft : event.clientX;
            const panelTracks = trackLayout.items.filter((item) => item.panelId === dragState.panelId);

            if (panelTracks.length === 0) {
                return;
            }

            let targetIndex = panelTracks.length - 1;
            for (let index = 0; index < panelTracks.length; index += 1) {
                const midpoint = panelTracks[index].x + panelTracks[index].width / 2;
                if (localX < midpoint) {
                    targetIndex = index;
                    break;
                }
            }

            const currentIndex = panel.tracks.findIndex((item) => item.trackId === dragState.trackId);
            if (currentIndex >= 0 && targetIndex !== currentIndex) {
                reorderTrack(activeCanvasId, dragState.panelId, currentIndex, targetIndex);
            }
        };

        const handleMouseUp = () => {
            setIsDraggingTrack(false);
            trackDragRef.current = null;
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isDraggingTrack, activeCanvas, activeCanvasId, reorderTrack, trackLayout.items]);

    const selectedCurveData = selectedCurveContext
        ? curveDataMapRef.current.get(selectedCurveContext.curve.curveId) ?? null
        : null;
    const selectedCurveMetadata = selectedCurveContext
        ? curveMetadataByWellRef.current[selectedCurveContext.curve.wellId]?.find((curve) => curve.curve_id === selectedCurveContext.curve.curveId) ?? null
        : null;
    const inspectorCurve = inspectorItem?.type === 'projectCurve' ? inspectorItem.curve : null;
    const inspectorDataset = inspectorItem?.type === 'projectDataset' ? inspectorItem.dataset : null;
    const inspectorWell = inspectorItem?.type === 'projectWell' ? inspectorItem.well : null;
    const canvasWidth = Math.max(surfaceSize.width, trackLayout.totalWidth);

    return (
        <div className="flex flex-col h-full w-full bg-[#0D1117]">
            <CanvasTabBar
                canvases={canvases}
                activeCanvasId={activeCanvasId}
                saveStatusByCanvasId={saveStatusByCanvasId}
                onCreateCanvas={handleCreateCanvas}
                onSelectCanvas={setActiveCanvas}
                onRenameCanvas={renameCanvas}
                onDeleteCanvas={deleteCanvas}
                onReorderCanvases={reorderCanvases}
                onSaveCanvas={(canvasId) => {
                    if (canvasId) {
                        void saveCanvasesToDB();
                    }
                }}
            />

            <div
                ref={surfaceRef}
                className="flex-1 relative overflow-hidden"
                tabIndex={0}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onContextMenu={handleCanvasContextMenu}
                onKeyDown={handleCanvasKeyDown}
                onWheel={(event) => {
                    if (!activeCanvas) {
                        return;
                    }
                    if (!event.ctrlKey && !event.metaKey) {
                        return;
                    }
                    event.preventDefault();
                    const factor = event.deltaY > 0 ? 1.2 : 0.85;
                    zoomWithFactor(factor);
                }}
                onMouseDown={(event) => {
                    surfaceRef.current?.focus();
                    if (event.button !== 0) {
                        return;
                    }
                    const surfaceRect = surfaceRef.current?.getBoundingClientRect();
                    if (!surfaceRect) {
                        return;
                    }
                    const scrollLeft = scrollRef.current?.scrollLeft ?? 0;
                    const localX = event.clientX - surfaceRect.left + scrollLeft;
                    const localY = event.clientY - surfaceRect.top;

                    if (localY <= HEADER_HEIGHT) {
                        return;
                    }

                    if (!activeCanvas) {
                        return;
                    }

                    const targetTrackLayout = trackLayout.items.find(
                        (item) => localX >= item.x && localX <= item.x + item.width,
                    );
                    if (!targetTrackLayout) {
                        return;
                    }

                    const panel = activeCanvas.panels.find((item) => item.panelId === targetTrackLayout.panelId);
                    const track = panel?.tracks.find((item) => item.trackId === targetTrackLayout.trackId);
                    if (!panel || !track) {
                        return;
                    }

                    let nearest: { curve: CurveOnTrack; distance: number } | null = null;
                    for (const curve of track.curves) {
                        if (curve.fill?.mode !== 'reference') {
                            continue;
                        }
                        const referenceValue = resolveReferenceValue(curve);
                        const baselineX = targetTrackLayout.x + valueToPixel(
                            referenceValue,
                            curve.scaleMin,
                            curve.scaleMax,
                            targetTrackLayout.width,
                            0,
                            curve.scaleType,
                            curve.scaleReversed,
                        );
                        const distance = Math.abs(localX - baselineX);
                        if (distance <= 6 && (!nearest || distance < nearest.distance)) {
                            nearest = { curve, distance };
                        }
                    }

                    if (nearest) {
                        baselineDragRef.current = {
                            panelId: panel.panelId,
                            trackId: track.trackId,
                            curve: nearest.curve,
                        };
                        setIsDraggingBaseline(true);
                    }
                }}
            >
                <div ref={scrollRef} className="absolute inset-0 overflow-x-auto overflow-y-hidden">
                    <div className="relative h-full" style={{ width: `${canvasWidth}px` }}>
                        <div ref={containerRef} className="absolute inset-0" />
                        {activeCanvas && trackLayout.items.map((item) => (
                            <div
                                key={`resize-${item.trackId}`}
                                className="absolute top-0 h-full w-[6px] cursor-col-resize"
                                style={{ left: item.x + item.width - 3 }}
                                onMouseDown={(event) => handleResizeStart(item.panelId, item.trackId, event)}
                            />
                        ))}
                    </div>
                </div>

                {!activeCanvas && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                        <div className="w-16 h-16 rounded-full bg-[#161B22] flex items-center justify-center mb-4">
                            <Plus size={32} className="text-[#2D3748]" />
                        </div>
                        <h3 className="text-[#64748B] font-inter text-sm mb-1">Create or open a Well Canvas</h3>
                        <p className="text-[#4B5563] font-inter text-xs">Double-click a well for auto-layout, or create a new empty canvas.</p>
                    </div>
                )}

                {activeCanvas && activeCanvas.panels.every((panel) => panel.tracks.length === 0) && (
                    <div className={`absolute inset-0 flex flex-col items-center justify-center text-center transition-colors ${isDragOver ? 'bg-[#3B82F6]/5' : 'bg-transparent'}`}>
                        <div className="w-14 h-14 rounded-full bg-[#161B22] flex items-center justify-center">
                            <Plus size={28} className={isDragOver ? 'text-[#3B82F6]' : 'text-[#2D3748]'} />
                        </div>
                    </div>
                )}

                {(loading || error || cursorDepth !== null) && (
                    <div className="absolute inset-x-0 top-0 px-4 py-3 pointer-events-none flex items-start justify-between">
                        <div className="space-y-2">
                            {loading && (
                                <div className="bg-[#161B22]/80 backdrop-blur-sm border border-[#1E2530] rounded-[6px] px-3 py-1.5 inline-flex items-center gap-2">
                                    <div className="w-3 h-3 border-2 border-[#3B82F6] border-t-transparent rounded-full animate-spin" />
                                    <span className="text-[11px] text-[#94A3B8] font-inter">Syncing Well Canvas...</span>
                                </div>
                            )}
                            {error && (
                                <div className="bg-red-500/10 border border-red-500/20 text-red-400 rounded-[6px] px-3 py-1.5 text-[11px] font-inter inline-block">
                                    {error}
                                </div>
                            )}
                        </div>
                        {cursorDepth !== null && (
                            <div className="bg-[#161B22]/80 backdrop-blur-sm border border-[#1E2530] rounded-[6px] px-3 py-1.5 text-[11px] text-[#E5E7EB] font-jetbrains">
                                Depth: {cursorDepth.toFixed(2)}
                            </div>
                        )}
                    </div>
                )}

                <CurveValueTooltip
                    depth={cursorDepth}
                    position={cursorPosition}
                    values={tooltipValues}
                    containerWidth={surfaceSize.width}
                    containerHeight={surfaceSize.height}
                />

                {canvasContextMenu && (
                    <div
                        className="fixed z-[120] bg-[#1C2128] border border-[#30363D] rounded-[6px] shadow-2xl p-1 flex flex-col gap-1"
                        style={{ left: canvasContextMenu.x, top: canvasContextMenu.y }}
                        onClick={(event) => event.stopPropagation()}
                    >
                        <button
                            type="button"
                            title="Add track"
                            onClick={() => {
                                let canvasId = activeCanvasId;
                                if (!canvasId) {
                                    canvasId = createCanvas(nextCanvasName);
                                    setActiveCanvas(canvasId);
                                }
                                if (!canvasId) {
                                    return;
                                }
                                const canvas = useCanvasStore.getState().canvases.find((item) => item.canvasId === canvasId) ?? null;
                                if (!canvas || canvas.panels.length === 0) {
                                    setError('Well Canvas is missing its primary panel');
                                    return;
                                }
                                const primaryPanel = canvas.panels[0];
                                const dropTarget = canvasContextMenu.dropTarget;
                                const targetPanelId = dropTarget?.panelId ?? primaryPanel.panelId;
                                let insertIndex: number | undefined;
                                if (dropTarget?.type === 'insert') {
                                    insertIndex = dropTarget.insertIndex;
                                } else if (dropTarget?.type === 'track') {
                                    const targetPanel = canvas.panels.find((panel) => panel.panelId === targetPanelId);
                                    const trackIndex = targetPanel?.tracks.findIndex((track) => track.trackId === dropTarget.trackId) ?? -1;
                                    if (trackIndex >= 0) {
                                        insertIndex = trackIndex + 1;
                                    }
                                }
                                const createdTrackId = addTrack(canvasId, targetPanelId, insertIndex);
                                if (!createdTrackId && targetPanelId !== primaryPanel.panelId) {
                                    addTrack(canvasId, primaryPanel.panelId);
                                }
                                clearCanvasContextMenu();
                            }}
                            className="w-8 h-8 flex items-center justify-center rounded-[6px] text-[#C9D1D9] hover:bg-[#21262D]"
                        >
                            <Plus size={16} />
                        </button>
                        <button
                            type="button"
                            title="Save canvas"
                            onClick={() => {
                                if (activeCanvasId) {
                                    void saveCanvasesToDB();
                                }
                                clearCanvasContextMenu();
                            }}
                            className="w-8 h-8 flex items-center justify-center rounded-[6px] text-[#C9D1D9] hover:bg-[#21262D]"
                        >
                            <Save size={16} />
                        </button>
                        <button
                            type="button"
                            title="Add depth track"
                            onClick={() => {
                                let canvasId = activeCanvasId;
                                if (!canvasId) {
                                    canvasId = createCanvas(nextCanvasName);
                                    setActiveCanvas(canvasId);
                                }
                                if (!canvasId) {
                                    return;
                                }
                                const canvas = useCanvasStore.getState().canvases.find((item) => item.canvasId === canvasId) ?? null;
                                if (!canvas || canvas.panels.length === 0) {
                                    setError('Well Canvas is missing its primary panel');
                                    return;
                                }
                                const primaryPanel = canvas.panels[0];
                                const dropTarget = canvasContextMenu.dropTarget;
                                const targetPanelId = dropTarget?.panelId ?? primaryPanel.panelId;
                                let insertIndex: number | undefined;
                                if (dropTarget?.type === 'insert') {
                                    insertIndex = dropTarget.insertIndex;
                                } else if (dropTarget?.type === 'track') {
                                    const targetPanel = canvas.panels.find((panel) => panel.panelId === targetPanelId);
                                    const trackIndex = targetPanel?.tracks.findIndex((track) => track.trackId === dropTarget.trackId) ?? -1;
                                    if (trackIndex >= 0) {
                                        insertIndex = trackIndex + 1;
                                    }
                                }
                                const createdTrackId = addTrack(canvasId, targetPanelId, insertIndex, 'depth');
                                if (!createdTrackId && targetPanelId !== primaryPanel.panelId) {
                                    addTrack(canvasId, primaryPanel.panelId, undefined, 'depth');
                                }
                                clearCanvasContextMenu();
                            }}
                            className="w-8 h-8 flex items-center justify-center rounded-[6px] text-[#C9D1D9] hover:bg-[#21262D]"
                        >
                            <Ruler size={16} />
                        </button>
                        <button
                            type="button"
                            title={crosshairEnabled ? 'Disable crosshair' : 'Enable crosshair'}
                            onClick={() => {
                                toggleCrosshair();
                                clearCanvasContextMenu();
                            }}
                            className="w-8 h-8 flex items-center justify-center rounded-[6px] text-[#C9D1D9] hover:bg-[#21262D]"
                        >
                            <Crosshair size={16} />
                        </button>
                        <button
                            type="button"
                            title="Zoom in"
                            onClick={() => {
                                zoomWithFactor(0.8);
                                clearCanvasContextMenu();
                            }}
                            className="w-8 h-8 flex items-center justify-center rounded-[6px] text-[#C9D1D9] hover:bg-[#21262D]"
                        >
                            <ZoomIn size={16} />
                        </button>
                        <button
                            type="button"
                            title="Zoom out"
                            onClick={() => {
                                zoomWithFactor(1.25);
                                clearCanvasContextMenu();
                            }}
                            className="w-8 h-8 flex items-center justify-center rounded-[6px] text-[#C9D1D9] hover:bg-[#21262D]"
                        >
                            <ZoomOut size={16} />
                        </button>
                        <button
                            type="button"
                            title="Reset zoom"
                            onClick={() => {
                                if (!activeCanvas) {
                                    return;
                                }
                                const fullDepthFrom = activeDepthRange?.depthFrom ?? activeCanvas.masterViewport.depthFrom;
                                const fullDepthTo = activeDepthRange?.depthTo ?? activeCanvas.masterViewport.depthTo;
                                updatePrimaryViewport(fullDepthFrom, fullDepthTo);
                                clearCanvasContextMenu();
                            }}
                            className="w-8 h-8 flex items-center justify-center rounded-[6px] text-[#C9D1D9] hover:bg-[#21262D]"
                        >
                            <RefreshCw size={16} />
                        </button>
                        {selectedCurveContexts.length === 1 && (
                            <>
                                <button
                                    type="button"
                                    title="Shade to left limit"
                                    onClick={() => {
                                        applyCurveFill(selectedCurveContexts[0], 'left');
                                        clearCanvasContextMenu();
                                    }}
                                    className="w-8 h-8 flex items-center justify-center rounded-[6px] text-[#C9D1D9] hover:bg-[#21262D]"
                                >
                                    <ArrowLeftToLine size={16} />
                                </button>
                                <button
                                    type="button"
                                    title="Shade to right limit"
                                    onClick={() => {
                                        applyCurveFill(selectedCurveContexts[0], 'right');
                                        clearCanvasContextMenu();
                                    }}
                                    className="w-8 h-8 flex items-center justify-center rounded-[6px] text-[#C9D1D9] hover:bg-[#21262D]"
                                >
                                    <ArrowRightToLine size={16} />
                                </button>
                                <button
                                    type="button"
                                    title="Set baseline (median)"
                                    onClick={() => {
                                        applyReferenceBaseline(selectedCurveContexts[0]);
                                        clearCanvasContextMenu();
                                    }}
                                    className="w-8 h-8 flex items-center justify-center rounded-[6px] text-[#C9D1D9] hover:bg-[#21262D]"
                                >
                                    <PaintBucket size={16} />
                                </button>
                            </>
                        )}
                        {selectedCurvePairForBetween && (
                            <>
                                <button
                                    type="button"
                                    title="Shade between curves"
                                    onClick={() => {
                                        applyBetweenFill(selectedCurvePairForBetween);
                                        clearCanvasContextMenu();
                                    }}
                                    className="w-8 h-8 flex items-center justify-center rounded-[6px] text-[#C9D1D9] hover:bg-[#21262D]"
                                >
                                    <Layers size={16} />
                                </button>
                            </>
                        )}
                    </div>
                )}

                {isJumpDepthOpen && activeCanvas && (
                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            submitJumpToDepth();
                        }}
                        className="absolute top-16 left-1/2 -translate-x-1/2 z-20 w-[280px] bg-[#161B22]/95 backdrop-blur-sm border border-[#2D3748] rounded-[6px] p-3 shadow-xl"
                    >
                        <div className="text-[11px] font-inter text-[#E5E7EB] mb-2">Jump to depth</div>
                        <div className="flex items-center gap-2">
                            <input
                                autoFocus
                                value={jumpDepthDraft}
                                onChange={(event) => setJumpDepthDraft(event.target.value)}
                                className="flex-1 bg-[#0D1117] border border-[#2D3748] rounded-[6px] px-3 py-2 text-sm text-white font-jetbrains outline-none focus:border-[#3B82F6]"
                            />
                            <button
                                type="submit"
                                className="px-3 py-2 bg-[#1D4ED8] text-white text-xs font-inter rounded-[6px]"
                            >
                                Go
                            </button>
                        </div>
                    </form>
                )}

                {isPropertiesPanelOpen && (
                    <PropertiesPanel
                        curve={selectedCurveContext?.curve ?? null}
                        subItem={selectedCurveSubItem}
                        track={selectedCurveContext?.track ?? selectedTrack}
                        curveData={selectedCurveData}
                        curveMetadata={selectedCurveMetadata ? {
                            datasetName: selectedCurveMetadata.dataset_name,
                            pointCount: selectedCurveMetadata.point_count,
                            depthFrom: selectedCurveMetadata.depth_from,
                            depthTo: selectedCurveMetadata.depth_to,
                        } : null}
                        projectCurve={inspectorCurve}
                        projectDataset={inspectorDataset}
                        projectWell={inspectorWell}
                        onClose={closePropertiesPanel}
                        onUpdateCurve={(updates) => {
                            if (!activeCanvas || !selectedCurveContext) {
                                return;
                            }
                            updateCurveProperties(
                                activeCanvas.canvasId,
                                selectedCurveContext.panelId,
                                selectedCurveContext.track.trackId,
                                selectedCurveContext.curve.instanceId,
                                updates,
                            );
                        }}
                        onUpdateTrack={(updates) => {
                            if (!activeCanvas || !selectedTrack) {
                                return;
                            }
                            const owningPanel = activeCanvas.panels.find((panel) => panel.tracks.some((track) => track.trackId === selectedTrack.trackId));
                            if (!owningPanel) {
                                return;
                            }
                            updateTrackProperties(activeCanvas.canvasId, owningPanel.panelId, selectedTrack.trackId, updates);
                        }}
                        onApplyPreset={(presetId: CurvePresetId) => {
                            if (!activeCanvas || !selectedCurveContext) {
                                return;
                            }
                            const preset = getCurvePreset(presetId);
                            if (!preset) {
                                return;
                            }
                            updateCurveProperties(
                                activeCanvas.canvasId,
                                selectedCurveContext.panelId,
                                selectedCurveContext.track.trackId,
                                selectedCurveContext.curve.instanceId,
                                preset.updates,
                            );
                        }}
                        onRemoveCurve={() => {
                            if (!activeCanvas || !selectedCurveContext) {
                                return;
                            }
                            removeCurveFromTrack(
                                activeCanvas.canvasId,
                                selectedCurveContext.panelId,
                                selectedCurveContext.track.trackId,
                                selectedCurveContext.curve.instanceId,
                            );
                        }}
                        onRemoveTrack={() => {
                            if (!activeCanvas || !selectedTrack) {
                                return;
                            }
                            const owningPanel = activeCanvas.panels.find((panel) => panel.tracks.some((track) => track.trackId === selectedTrack.trackId));
                            if (!owningPanel) {
                                return;
                            }
                            removeTrack(activeCanvas.canvasId, owningPanel.panelId, selectedTrack.trackId);
                        }}
                        onMoveTrackLeft={selectedTrackContext && selectedTrackContext.index > 0 ? () => moveSelectedTrack(-1) : undefined}
                        onMoveTrackRight={selectedTrackContext && activeCanvas ? (() => {
                            const panel = activeCanvas.panels.find((item) => item.panelId === selectedTrackContext.panelId);
                            if (!panel) {
                                return;
                            }
                            if (selectedTrackContext.index < panel.tracks.length - 1) {
                                moveSelectedTrack(1);
                            }
                        }) : undefined}
                        onSetTrackScaleType={(scaleType) => {
                            if (!activeCanvas || !selectedTrack) {
                                return;
                            }
                            const owningPanel = activeCanvas.panels.find((panel) => panel.tracks.some((track) => track.trackId === selectedTrack.trackId));
                            if (!owningPanel) {
                                return;
                            }
                            selectedTrack.curves.forEach((curve) => {
                                updateCurveProperties(
                                    activeCanvas.canvasId,
                                    owningPanel.panelId,
                                    selectedTrack.trackId,
                                    curve.instanceId,
                                    { scaleType },
                                );
                            });
                        }}
                        onReorderCurve={(direction) => {
                            if (!activeCanvas || !selectedCurveContext) return;
                            useCanvasStore.getState().reorderCurveOnTrack(
                                activeCanvas.canvasId,
                                selectedCurveContext.panelId,
                                selectedCurveContext.track.trackId,
                                selectedCurveContext.curve.instanceId,
                                direction
                            );
                        }}
                        curveIndex={selectedCurveContext ? selectedCurveContext.track.curves.findIndex(c => c.instanceId === selectedCurveContext.curve.instanceId) : undefined}
                        totalCurves={selectedCurveContext ? selectedCurveContext.track.curves.length : undefined}
                    />
                )}

            </div>
        </div>
    );
};

export default WellCanvasView;
