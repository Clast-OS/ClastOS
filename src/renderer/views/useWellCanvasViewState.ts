import { useRef, useState } from 'react';

export function useWellCanvasViewState() {
    const surfaceRef = useRef<HTMLDivElement>(null);
    const scrollRef = useRef<HTMLDivElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const pendingAdditiveSelectRef = useRef(false);
    const fillOrderSeedRef = useRef(1);
    const [cursorPosition, setCursorPosition] = useState<{ x: number; y: number } | null>(null);
    const [surfaceSize, setSurfaceSize] = useState({ width: 0, height: 0 });
    const [isJumpDepthOpen, setIsJumpDepthOpen] = useState(false);
    const [jumpDepthDraft, setJumpDepthDraft] = useState('');
    const [canvasContextMenu, setCanvasContextMenu] = useState<any>(null);
    const [zoneCreationMode, setZoneCreationMode] = useState(false);

    return {
        surfaceRef, scrollRef, containerRef, pendingAdditiveSelectRef, fillOrderSeedRef,
        cursorPosition, setCursorPosition, surfaceSize, setSurfaceSize,
        isJumpDepthOpen, setIsJumpDepthOpen, jumpDepthDraft, setJumpDepthDraft,
        canvasContextMenu, setCanvasContextMenu,
        zoneCreationMode, setZoneCreationMode,
    };
}
