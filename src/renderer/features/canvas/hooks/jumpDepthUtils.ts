import type { CanvasDocument } from '../../canvas-engine/models';

interface JumpDepthDeps {
    activeCanvas: CanvasDocument | null;
    activeDepthRange: { depthFrom: number; depthTo: number } | null;
    jumpDepthDraft: string;
    updatePrimaryViewport: (depthFrom: number, depthTo: number) => void;
    setError: (msg: string | null) => void;
    setIsJumpDepthOpen: (value: boolean) => void;
    setJumpDepthDraft: (value: string) => void;
}

export function submitJumpToDepth(deps: JumpDepthDeps): void {
    const {
        activeCanvas,
        activeDepthRange,
        jumpDepthDraft,
        updatePrimaryViewport,
        setError,
        setIsJumpDepthOpen,
        setJumpDepthDraft,
    } = deps;
    if (!activeCanvas) return;
    const visibleSpan =
        activeCanvas.masterViewport.depthTo -
        activeCanvas.masterViewport.depthFrom;
    const fullDepthFrom =
        activeDepthRange?.depthFrom ?? activeCanvas.masterViewport.depthFrom;
    const fullDepthTo =
        activeDepthRange?.depthTo ?? activeCanvas.masterViewport.depthTo;
    const targetDepth = Number.parseFloat(jumpDepthDraft);
    if (!Number.isFinite(targetDepth)) {
        setError('Depth must be a valid number');
        return;
    }
    const maxDepthFrom = Math.max(fullDepthFrom, fullDepthTo - visibleSpan);
    const nextFrom = Math.min(
        Math.max(targetDepth - visibleSpan / 2, fullDepthFrom),
        maxDepthFrom,
    );
    updatePrimaryViewport(nextFrom, nextFrom + visibleSpan);
    setIsJumpDepthOpen(false);
    setJumpDepthDraft('');
}
