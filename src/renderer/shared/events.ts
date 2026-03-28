/**
 * Typed cross-feature event bus for ClastOS.
 *
 * Rules:
 *  - Features MUST NOT import from each other's internal files.
 *  - Cross-feature side-effects are communicated exclusively via these typed events.
 *  - To add a new event: add an entry to ClastosEventMap, then use emit/on.
 *
 * @example
 *   // Emitting (e.g. from projectStore after wells refresh)
 *   emit('well:loaded', { wellId: '123', name: 'Well A' });
 *
 *   // Listening (e.g. in a canvas hook)
 *   useEffect(() => on('well:loaded', ({ wellId }) => { ... }), []);
 */

// ── Event map — add new cross-feature events here ───────────────────────────
export interface ClastosEventMap {
    /** A well has been loaded or refreshed in the project browser. */
    'well:loaded': { wellId?: string; name?: string };

    /** A curve was dropped onto the canvas from the project browser. */
    'curve:dropped-on-canvas': {
        curveId: string;
        curveName: string;
        wellId: string;
        wellName: string;
        canvasId: string;
        panelId: string;
        trackId: string;
    };

    /** The canvas selection changed (depth points selected). */
    'canvas:selection-changed': {
        selectedDepths: string[];
        wellId: string | null;
        source: 'canvas' | 'crossplot' | 'agent' | null;
    };

    /** The cursor depth changed (used by crossplot to show synchronized crosshair). */
    'depth:cursor-moved': { depth: number | null };

    /** A project was opened or changed. */
    'project:opened': { projectId: string; projectName: string };

    /** A project was closed. */
    'project:closed': Record<string, never>;
}

// ── emit / on helpers ────────────────────────────────────────────────────────

/**
 * Dispatch a typed ClastOS event on the window.
 */
export function emit<K extends keyof ClastosEventMap>(
    type: K,
    detail: ClastosEventMap[K],
): void {
    window.dispatchEvent(new CustomEvent(type, { detail }));
}

/**
 * Subscribe to a typed ClastOS event.
 * Returns an unsubscribe function — use it as a cleanup in useEffect.
 *
 * @example
 *   useEffect(() => on('well:loaded', handler), []);
 */
export function on<K extends keyof ClastosEventMap>(
    type: K,
    handler: (detail: ClastosEventMap[K]) => void,
): () => void {
    const listener = (e: Event) => handler((e as CustomEvent<ClastosEventMap[K]>).detail);
    window.addEventListener(type, listener);
    return () => window.removeEventListener(type, listener);
}
