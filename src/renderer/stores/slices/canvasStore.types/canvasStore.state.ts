import type { CanvasDocument } from '../../../features/canvas-engine/models';
import type { LinkedSelectionState, InspectorItem } from './canvasStore.types';
import type { CanvasStateMethods } from './canvasStore.methods';

interface CanvasStateBase {
    canvases: CanvasDocument[];
    saveStatusByCanvasId: Record<string, 'saving' | 'saved' | null>;
    isDirty: Record<string, boolean>;
    activeCanvasId: string | null;
    activeWellId: string | null;
    activeWellName: string | null;
    selectedTrackId: string | null;
    selectedCurveInstanceId: string | null;
    selectedCurveInstanceIds: string[];
    selectedCurveSubItem: 'curve' | 'shading' | null;
    linkedSelection: LinkedSelectionState;
    inspectorItem: InspectorItem;
    isPropertiesPanelOpen: boolean;
    cursorDepth: number | null;
    crosshairEnabled: boolean;
    zoneCreationTrackId: string | null;
    zoneCreationExitPromptTrackId: string | null;
}

export interface CanvasState extends CanvasStateBase, CanvasStateMethods {}
export type CanvasStateWithMethods = CanvasState;
