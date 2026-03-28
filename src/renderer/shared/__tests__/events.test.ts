// @vitest-environment jsdom

/**
 * Regression test: typed event bus must remain stable.
 *
 * Guards that emit/on are exported and that events can be dispatched and received
 * without runtime errors.
 */
import { describe, it, expect } from 'vitest';
import { emit, on } from '../events';

describe('shared event bus', () => {
    it('exports emit and on functions', () => {
        expect(typeof emit).toBe('function');
        expect(typeof on).toBe('function');
    });

    it('on() returns an unsubscribe function', () => {
        const unsub = on('well:loaded', () => {});
        expect(typeof unsub).toBe('function');
        unsub();
    });

    it('emit() dispatches a CustomEvent that on() receives', () => {
        let received: { wellId?: string; name?: string } | null = null;
        const unsub = on('well:loaded', (detail) => { received = detail; });

        emit('well:loaded', { wellId: 'w1', name: 'Test Well' });

        expect(received).toBeTruthy();
        expect((received as unknown as { wellId?: string }).wellId).toBe('w1');

        unsub();
    });

    it('unsubscribing stops receiving events', () => {
        let callCount = 0;
        const unsub = on('project:opened', () => { callCount++; });
        unsub();

        emit('project:opened', { projectId: 'p1', projectName: 'My Project' });

        expect(callCount).toBe(0);
    });

    it('depth:cursor-moved event carries depth payload', () => {
        let receivedDepth: number | null = null;
        const unsub = on('depth:cursor-moved', ({ depth }) => { receivedDepth = depth; });

        emit('depth:cursor-moved', { depth: 1234.5 });

        expect(receivedDepth).toBe(1234.5);
        unsub();
    });
});
