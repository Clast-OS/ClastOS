const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);

export function depthAtY(clientY: number, container: HTMLDivElement | null, depthFrom: number, depthSpan: number): number | null {
    if (!container) return null;
    const rect = container.getBoundingClientRect();
    const ratio = clamp((clientY - rect.top) / Math.max(rect.height, 1), 0, 1);
    return depthFrom + ratio * depthSpan;
}

export function applyViewportAtClientY(clientY: number, anchorRatio: number, viewportSpan: number, depthFrom: number, depthSpan: number, depthTo: number, container: HTMLDivElement | null, onViewportChange: (from: number, to: number) => void) {
    const depth = depthAtY(clientY, container, depthFrom, depthSpan);
    if (depth === null) return;
    const nextDepthFrom = clamp(depth - viewportSpan * anchorRatio, depthFrom, depthTo - viewportSpan);
    onViewportChange(nextDepthFrom, nextDepthFrom + viewportSpan);
}

export { clamp };
