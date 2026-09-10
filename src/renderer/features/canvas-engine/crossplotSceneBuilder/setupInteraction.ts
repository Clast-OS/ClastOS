export function setupInteraction(
    view: HTMLCanvasElement,
    handlers: {
        onDown: (e: MouseEvent) => void;
        onUp: (e: MouseEvent) => void;
        onMove: (e: MouseEvent) => void;
        onLeave: () => void;
        onWheel: (e: WheelEvent) => void;
        onDblClick: () => void;
        onKeyDown: (e: KeyboardEvent) => void;
    },
): () => void {
    view.style.cursor = 'grab';
    view.addEventListener('mousemove', handlers.onMove);
    view.addEventListener('mouseleave', handlers.onLeave);
    view.addEventListener('mousedown', handlers.onDown);
    view.addEventListener('mouseup', handlers.onUp);
    view.addEventListener('wheel', handlers.onWheel);
    view.addEventListener('dblclick', handlers.onDblClick);
    window.addEventListener('keydown', handlers.onKeyDown);
    return () => {
        view.removeEventListener('mousemove', handlers.onMove);
        view.removeEventListener('mouseleave', handlers.onLeave);
        view.removeEventListener('mousedown', handlers.onDown);
        view.removeEventListener('mouseup', handlers.onUp);
        view.removeEventListener('wheel', handlers.onWheel);
        view.removeEventListener('dblclick', handlers.onDblClick);
        window.removeEventListener('keydown', handlers.onKeyDown);
    };
}
