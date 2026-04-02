import { useEffect } from 'react';
import type React from 'react';

export function useCanvasMountEffects(surfaceRef: React.RefObject<HTMLDivElement | null>, setSurfaceSize: (size: { width: number; height: number }) => void) {
    useEffect(() => {
        if (!surfaceRef.current) return;
        const observer = new ResizeObserver((entries) => {
            const entry = entries[0];
            if (!entry) return;
            setSurfaceSize({ width: entry.contentRect.width, height: entry.contentRect.height });
        });
        observer.observe(surfaceRef.current);
        return () => observer.disconnect();
    }, []);
}
