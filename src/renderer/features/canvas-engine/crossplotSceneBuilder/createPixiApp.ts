import * as PIXI from 'pixi.js';

export function createPixiApp(container: HTMLDivElement): PIXI.Application {
    return new PIXI.Application({
        width: container.clientWidth, height: container.clientHeight,
        backgroundColor: 0x0F1117, antialias: true,
        resolution: window.devicePixelRatio || 1, autoDensity: true,
    });
}
