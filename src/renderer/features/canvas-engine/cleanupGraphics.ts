import * as PIXI from 'pixi.js';

export function cleanupOrphanedGraphics(
    graphicsMap: Map<string, PIXI.Graphics>,
    container: PIXI.Container,
    trackCurves: Array<{ instanceId: string }>,
    _includeFillCheck = false,
): void {
    graphicsMap.forEach((graphics, instanceId) => {
        const exists = trackCurves.some((c) => c.instanceId === instanceId);
        if (!exists) {
            container.removeChild(graphics);
            graphics.destroy();
            graphicsMap.delete(instanceId);
        }
    });
}
