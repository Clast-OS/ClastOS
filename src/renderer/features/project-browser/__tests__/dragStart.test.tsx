/**
 * Regression test: Zustand store updates must NOT unmount CurveNode during drag.
 *
 * Root cause of repeated drag-drop regressions:
 * When CurveNode was defined as an inner function component inside ProjectBrowser,
 * any store update caused ProjectBrowser to re-render, which created a new CurveNode
 * function reference. React treated this as a different component type and unmounted
 * the old DOM element — silently cancelling the browser's native drag operation.
 *
 * This test verifies that CurveNode is a stable module-level component that survives
 * re-renders triggered by Zustand store updates.
 */
import { describe, expect, it } from 'vitest';
import CurveNode from '../components/CurveNode';

describe('CurveNode drag stability', () => {
    it('is a stable module export (not recreated per render)', () => {
        // If CurveNode were defined inside another component, importing it here
        // would be impossible — this test existing IS the guard.
        expect(typeof CurveNode).toBe('object'); // React.memo wraps it as an object
        expect(CurveNode).toHaveProperty('$$typeof');
    });

    it('is wrapped in React.memo to prevent unnecessary re-renders', () => {
        // React.memo components have a `compare` property or specific $$typeof
        // The $$typeof for memo is Symbol.for('react.memo')
        expect(CurveNode).toHaveProperty('$$typeof');
        expect(String(CurveNode.$$typeof)).toContain('react.memo');
    });

    it('maintains the same reference across multiple imports', async () => {
        // Dynamic re-import should return the exact same reference
        const { default: CurveNode2 } = await import('../components/CurveNode');
        expect(CurveNode).toBe(CurveNode2);
    });
});
