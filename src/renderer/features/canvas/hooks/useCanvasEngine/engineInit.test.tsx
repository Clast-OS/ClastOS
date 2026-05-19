// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { act, useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CanvasEngine } from '../../../canvas-engine/CanvasEngine';
import { useEngineInit } from './engineInit';

const engineInstances: Array<{ destroy: () => void }> = [];
const noop = () => undefined;

vi.mock('../../../canvas-engine/CanvasEngine', () => ({
    CanvasEngine: vi.fn(function CanvasEngineMock() {
        const engine = { destroy: vi.fn() };
        engineInstances.push(engine);
        return engine;
    }),
}));

function Harness({ canvasId }: { canvasId: string | null }) {
    const engineRef = useRef<CanvasEngine | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const pendingAdditiveSelectRef = useRef(false);
    useEngineInit(engineRef, containerRef, pendingAdditiveSelectRef, noop, canvasId);
    return canvasId ? <div ref={containerRef} /> : null;
}

describe('useEngineInit', () => {
    const originalRaf = globalThis.requestAnimationFrame;
    const originalRect = HTMLElement.prototype.getBoundingClientRect;

    afterEach(() => {
        engineInstances.length = 0;
        globalThis.requestAnimationFrame = originalRaf;
        HTMLElement.prototype.getBoundingClientRect = originalRect;
        document.body.innerHTML = '';
    });

    it('initializes after an empty canvas receives its first binding', async () => {
        globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
            cb(0);
            return 1;
        }) as typeof requestAnimationFrame;
        HTMLElement.prototype.getBoundingClientRect = () => ({
            width: 600,
            height: 400,
            top: 0,
            left: 0,
            bottom: 400,
            right: 600,
            x: 0,
            y: 0,
            toJSON: () => ({}),
        });

        const view = render(<Harness canvasId={null} />);
        expect(engineInstances.length).toBe(0);

        await act(async () => view.rerender(<Harness canvasId="canvas-1" />));

        expect(engineInstances.length).toBe(1);
    });
});
