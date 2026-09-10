import type { CanvasDocument } from '../../canvas-engine/models';
import type { CanvasLayoutTemplateId } from '../../canvas-engine/layoutTemplates';
import { submitJumpToDepth as jumpToDepth } from './jumpDepthUtils';

interface UseCanvasCallbacksCurveParams {
    activeCanvas: CanvasDocument | null;
    primaryWellId: string | null;
    primaryWellName: string | null;
    nextCanvasName: string;
    jumpDepthDraft: string;
    activeDepthRange: { depthFrom: number; depthTo: number } | null;
    createCanvas: (name: string) => string;
    createCanvasFromTemplate: (
        templateId: CanvasLayoutTemplateId,
        wellId: string,
        wellName: string,
    ) => Promise<string>;
    setActiveCanvas: (canvasId: string) => void;
    bindCanvasToView: (canvasId: string) => void;
    updatePrimaryViewport: (depthFrom: number, depthTo: number) => void;
    setError: (msg: string | null) => void;
    setJumpDepthDraft: (value: string) => void;
    setIsJumpDepthOpen: (value: boolean) => void;
}

export function useCanvasCallbacksCurve(params: UseCanvasCallbacksCurveParams) {
    const {
        activeCanvas,
        primaryWellId,
        primaryWellName,
        nextCanvasName,
        jumpDepthDraft,
        activeDepthRange,
        createCanvas,
        createCanvasFromTemplate,
        setActiveCanvas,
        bindCanvasToView,
        updatePrimaryViewport,
        setError,
        setJumpDepthDraft,
        setIsJumpDepthOpen,
    } = params;

    const handleCreateCanvas = (templateId: CanvasLayoutTemplateId) => {
        if (templateId === 'empty') {
            const canvasId = createCanvas(nextCanvasName);
            setActiveCanvas(canvasId);
            bindCanvasToView(canvasId);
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
                bindCanvasToView(canvasId);
                setError(null);
            })
            .catch((err: unknown) => {
                setError(
                    err instanceof Error
                        ? err.message
                        : 'Failed to create template canvas',
                );
            });
    };

    const submitJumpToDepth = () => {
        jumpToDepth({
            activeCanvas,
            activeDepthRange,
            jumpDepthDraft,
            updatePrimaryViewport,
            setError,
            setIsJumpDepthOpen,
            setJumpDepthDraft,
        });
    };

    return { handleCreateCanvas, submitJumpToDepth };
}
