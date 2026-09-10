// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { CanvasViewport } from './CanvasViewport';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('CanvasViewport', () => {
    it('lets the canvas wrapper follow panel width without React resize state', () => {
        const host = document.createElement('div');
        const root = createRoot(host);
        act(() => {
            root.render(
                <CanvasViewport
                    surfaceRef={{ current: null }}
                    scrollRef={{ current: null }}
                    containerRef={{ current: null }}
                    canvasMinWidth={320}
                    activeCanvas={null}
                    trackLayoutItems={[]}
                    isDragOver={false}
                    onDragOver={() => undefined}
                    onDragLeave={() => undefined}
                    onDrop={() => undefined}
                    onContextMenu={() => undefined}
                    onKeyDown={() => undefined}
                    onMouseDown={() => undefined}
                    handleTrackResizeStart={() => undefined}
                />,
            );
        });
        const scroller = host.querySelector('.absolute.inset-0.overflow-x-scroll') as HTMLDivElement | null;
        const wrapper = host.querySelector('.relative.h-full') as HTMLDivElement | null;
        expect(scroller?.className).toContain('overflow-x-scroll');
        expect(wrapper?.style.width).toBe('100%');
        expect(wrapper?.style.minWidth).toBe('320px');
        act(() => root.unmount());
    });
});
