import type { CanvasDocument, CurveOnTrack, PanelViewport, Track, TrackType } from '../../features/canvas-engine/models';
import type { CanvasLayoutTemplateId } from '../../features/canvas-engine/layoutTemplates';

export interface ViewportState {
    depthFrom: number;
    depthTo: number;
    pixelsPerUnit: number;
}

export interface ProjectCurveInspector {
    curveId: string;
    curveName: string;
    unit: string;
    wellId: string;
    wellName: string;
    datasetName?: string;
    pointCount?: number;
    depthFrom?: number;
    depthTo?: number;
    minValue?: number | null;
    maxValue?: number | null;
    meanValue?: number | null;
    statsLoading?: boolean;
    category?: string;
}

export interface ProjectDatasetInspector {
    datasetId: string;
    datasetName: string;
    wellId: string;
    wellName: string;
    curveCount: number;
}

export interface ProjectWellInspector {
    wellId: string;
    wellName: string;
    datasetCount: number;
    curveCount: number;
    unitSystem?: 'ft' | 'm';
}

export type InspectorItem =
    | { type: 'projectCurve'; curve: ProjectCurveInspector }
    | { type: 'projectDataset'; dataset: ProjectDatasetInspector }
    | { type: 'projectWell'; well: ProjectWellInspector }
    | null;

export interface LinkedSelectionState {
    sourceCanvasId: string | null;
    depthFrom: number | null;
    depthTo: number | null;
    curveInstanceIds: string[];
    updatedAt: string | null;
}

export interface CanvasState {
    // Document state
    canvases: CanvasDocument[];
    saveStatusByCanvasId: Record<string, 'saving' | 'saved' | null>;

    // Selection state
    activeCanvasId: string | null;
    activeWellId: string | null;
    activeWellName: string | null;
    selectedTrackId: string | null;
    selectedCurveInstanceId: string | null;
    selectedCurveInstanceIds: string[];
    selectedCurveSubItem: 'curve' | 'shading' | null;
    linkedSelection: LinkedSelectionState;

    // Inspector state
    inspectorItem: InspectorItem;
    isPropertiesPanelOpen: boolean;

    // Viewport state
    cursorDepth: number | null;
    crosshairEnabled: boolean;

    // Document methods
    createCanvas: (name: string) => string;
    createCanvasFromTemplate: (templateId: CanvasLayoutTemplateId, wellId?: string, wellName?: string) => Promise<string>;
    deleteCanvas: (canvasId: string) => void;
    renameCanvas: (canvasId: string, name: string) => void;
    reorderCanvases: (sourceIndex: number, targetIndex: number) => void;
    loadCanvasesFromDB: () => Promise<void>;
    saveCanvasesToDB: () => Promise<void>;
    openWellCanvasForWell: (wellId: string, wellName: string) => Promise<string>;
    resetCanvasState: () => void;

    // Selection methods
    setActiveCanvas: (canvasId: string) => void;
    setActiveWell: (wellId: string | null, wellName: string | null) => void;
    selectCurve: (instanceId: string | null, subItem?: 'curve' | 'shading' | null, additive?: boolean) => void;
    selectTrack: (trackId: string | null) => void;
    setLinkedSelection: (selection: Omit<LinkedSelectionState, 'updatedAt'>) => void;
    clearLinkedSelection: () => void;

    // Inspector methods
    inspectProjectCurve: (curve: ProjectCurveInspector) => void;
    inspectProjectDataset: (dataset: ProjectDatasetInspector) => void;
    inspectProjectWell: (well: ProjectWellInspector) => void;
    clearInspector: () => void;
    openPropertiesPanel: () => void;
    closePropertiesPanel: () => void;
    togglePropertiesPanel: () => void;

    // Track/curve methods
    addTrack: (canvasId: string, panelId: string, insertIndex?: number, type?: TrackType) => string | null;
    removeTrack: (canvasId: string, panelId: string, trackId: string) => void;
    reorderTrack: (canvasId: string, panelId: string, sourceIndex: number, targetIndex: number) => void;
    addCurveToTrack: (
        canvasId: string,
        panelId: string,
        trackId: string,
        curve: Omit<CurveOnTrack, 'instanceId'>,
    ) => void;
    removeCurveFromTrack: (
        canvasId: string,
        panelId: string,
        trackId: string,
        instanceId: string,
    ) => void;
    reorderCurveOnTrack: (
        canvasId: string,
        panelId: string,
        trackId: string,
        instanceId: string,
        direction: number,
    ) => void;
    applyCurveFill: (
        context: { panelId: string; track: Track; curve: CurveOnTrack },
        fillType: string,
    ) => void;
    updateCurveProperties: (
        canvasId: string,
        panelId: string,
        trackId: string,
        instanceId: string,
        updates: Partial<CurveOnTrack>,
    ) => void;
    updateTrackProperties: (
        canvasId: string,
        panelId: string,
        trackId: string,
        updates: Partial<Track>,
    ) => void;
    updatePanelViewport: (
        canvasId: string,
        panelId: string,
        viewport: PanelViewport,
    ) => void;
    updatePrimaryViewport: (depthFrom: number, depthTo: number) => void;

    // Viewport methods
    setCursorDepth: (depth: number | null) => void;
    setCrosshairEnabled: (enabled: boolean) => void;
    toggleCrosshair: () => void;
}
