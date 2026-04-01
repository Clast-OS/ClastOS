interface ViewportKeyContext {
    key: string;
    visibleSpan: number;
    fullDepthFrom: number;
    fullDepthTo: number;
    fullSpan: number;
    masterDepthFrom: number;
    cursorDepth: number | null;
    updatePrimaryViewport: (depthFrom: number, depthTo: number) => void;
    setIsJumpDepthOpen: (open: boolean) => void;
    setJumpDepthDraft: (draft: string) => void;
    preventDefault: () => void;
}

/** Returns true if the key was handled. */
export function handleViewportKey(ctx: ViewportKeyContext): boolean {
    const { key, visibleSpan, fullDepthFrom, fullDepthTo, fullSpan, masterDepthFrom, cursorDepth, updatePrimaryViewport, setIsJumpDepthOpen, setJumpDepthDraft, preventDefault } = ctx;
    const scrollBy = (delta: number) => {
        const maxFrom = Math.max(fullDepthFrom, fullDepthTo - visibleSpan);
        const nextFrom = Math.min(Math.max(masterDepthFrom + delta, fullDepthFrom), maxFrom);
        updatePrimaryViewport(nextFrom, nextFrom + visibleSpan);
    };
    switch (key) {
    case 'Home':
        preventDefault();
        updatePrimaryViewport(fullDepthFrom, fullDepthFrom + visibleSpan);
        return true;
    case 'End':
        preventDefault();
        updatePrimaryViewport(fullDepthTo - visibleSpan, fullDepthTo);
        return true;
    case '0':
        preventDefault();
        updatePrimaryViewport(fullDepthFrom, fullDepthTo);
        return true;
    case '+': case '=': {
        preventDefault();
        const nextSpan = Math.max(visibleSpan * 0.8, 10);
        const center = masterDepthFrom + visibleSpan / 2;
        updatePrimaryViewport(center - nextSpan / 2, center + nextSpan / 2);
        return true;
    }
    case '-': {
        preventDefault();
        const nextSpan = Math.min(visibleSpan * 1.25, fullSpan);
        const center = masterDepthFrom + visibleSpan / 2;
        const nextFrom = Math.max(fullDepthFrom, center - nextSpan / 2);
        updatePrimaryViewport(nextFrom, Math.min(fullDepthTo, nextFrom + nextSpan));
        return true;
    }
    case 'g': case 'G':
        preventDefault();
        setJumpDepthDraft(cursorDepth !== null ? cursorDepth.toFixed(2) : masterDepthFrom.toFixed(2));
        setIsJumpDepthOpen(true);
        return true;
    case 'ArrowUp':
        preventDefault();
        scrollBy(-Math.max(1, visibleSpan * 0.05));
        return true;
    case 'ArrowDown':
        preventDefault();
        scrollBy(Math.max(1, visibleSpan * 0.05));
        return true;
    default:
        return false;
    }
}
