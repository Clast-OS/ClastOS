import type { CanvasState } from './canvasStore.types';

type SetState = (partial: Partial<CanvasState> | ((state: CanvasState) => Partial<CanvasState>)) => void;

export function createSelectCurve(set: SetState) {
    return (
        instanceId: string | null,
        subItem: 'curve' | 'shading' | null = null,
        additive = false,
    ) => {
        set((state) => {
            if (!instanceId) {
                return {
                    selectedCurveInstanceId: null,
                    selectedCurveInstanceIds: [],
                    selectedCurveSubItem: null,
                    inspectorItem: state.inspectorItem,
                    isPropertiesPanelOpen: state.selectedTrackId !== null,
                };
            }

            if (additive) {
                const nextIds = state.selectedCurveInstanceIds.includes(instanceId)
                    ? state.selectedCurveInstanceIds.filter((id) => id !== instanceId)
                    : [...state.selectedCurveInstanceIds, instanceId];
                const trimmed = nextIds.slice(-2);
                return {
                    selectedCurveInstanceId: instanceId,
                    selectedCurveInstanceIds: trimmed.length > 0 ? trimmed : [instanceId],
                    selectedCurveSubItem: subItem,
                    inspectorItem: null,
                    isPropertiesPanelOpen: true,
                };
            }

            return {
                selectedCurveInstanceId: instanceId,
                selectedCurveInstanceIds: [instanceId],
                selectedCurveSubItem: subItem,
                inspectorItem: null,
                isPropertiesPanelOpen: true,
            };
        });
    };
}
