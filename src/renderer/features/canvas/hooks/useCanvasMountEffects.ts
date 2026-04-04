import { useEffect, useRef } from 'react';
import type React from 'react';

export function useCanvasMountEffects(surfaceRef: React.RefObject<HTMLDivElement | null>, setSurfaceSize: (size: { width: number; height: number }) => void) {
    const prevRef = useRef({ width: 0, height: 0 });

    useEffect(() => {
        if (!surfaceRef.current) return;

        const observer = new ResizeObserver((entries) => {
            const entry = entries[0];
            if (!entry) return;
            const w = Math.round(entry.contentRect.width);
            const h = Math.round(entry.contentRect.height);
            if (w === 0 || h === 0) return;
            if (w === prevRef.current.width && h === prevRef.current.height) return;
            prevRef.current = { width: w, height: h };
            setSurfaceSize({ width: w, height: h });
        });
        observer.observe(surfaceRef.current);
        return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
}
