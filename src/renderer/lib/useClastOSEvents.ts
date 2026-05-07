import { useEffect, useRef } from 'react';

const DEBOUNCE_MS = 100;
type EventCallback = (type: string, payload: unknown) => void;
type SubscribeFn = (cb: (type: string, payload: unknown) => void) => () => void;

export function createEventSubscription(
    subscribe: SubscribeFn | undefined,
    onEvent: EventCallback,
): () => void {
    const timers = new Map<string, ReturnType<typeof setTimeout>>();

    const debouncedCall = (type: string, payload: unknown) => {
        const existing = timers.get(type);
        if (existing) clearTimeout(existing);
        timers.set(type, setTimeout(() => {
            onEvent(type, payload);
            timers.delete(type);
        }, DEBOUNCE_MS));
    };

    if (!subscribe) return () => {};
    return subscribe((type, payload) => debouncedCall(type, payload));
}

export function useClastOSEvents(callback: EventCallback): void {
    const cbRef = useRef(callback);
    cbRef.current = callback;

    useEffect(() => {
        const unsub = createEventSubscription(
            window.electronAPI?.onClastOSEvent,
            (type, payload) => cbRef.current(type, payload),
        );
        return () => { unsub(); };
    }, []);
}