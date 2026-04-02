export function setupResizeObserver(container: HTMLDivElement, onResize: () => void): ResizeObserver {
    const obs = new ResizeObserver(() => onResize());
    obs.observe(container);
    return obs;
}
