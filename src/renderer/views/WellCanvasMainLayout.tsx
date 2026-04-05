import type { ComponentProps } from 'react';
import { CanvasViewport } from './CanvasViewport';
import { CanvasOverlay } from './CanvasOverlay';

export function WellCanvasMainLayout({
    viewport,
    overlay,
}: {
    viewport: ComponentProps<typeof CanvasViewport>;
    overlay: ComponentProps<typeof CanvasOverlay>;
}) {
    return (
        <div className="flex flex-col h-full w-full bg-[#0D1117]">
            <div className="flex-1 relative overflow-hidden flex flex-col">
                <CanvasViewport {...viewport} />
                <CanvasOverlay {...overlay} />
            </div>
        </div>
    );
}
