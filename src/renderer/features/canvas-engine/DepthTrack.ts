import * as PIXI from 'pixi.js';
import type { ViewportState } from './types';
import { labelStyle } from './DepthTrackConstants';
import { renderDepthTrackBackground, renderDepthLabels, renderMinimap, updateHeaderLabels } from './DepthTrackRenderer';

export { DEPTH_TRACK_WIDTH, HEADER_HEIGHT } from './DepthTrackConstants';

export class DepthTrack {
    public container: PIXI.Container;
    private graphics: PIXI.Graphics;
    private headerBg: PIXI.Graphics;
    private minimap: PIXI.Graphics;
    private titleText: PIXI.Text;
    private unitText: PIXI.Text;
    private scaleText: PIXI.Text;
    private depthLabelText: PIXI.Text;
    private labelPool: PIXI.Text[] = [];
    private activeLabelCount = 0;

    constructor() {
        this.container = new PIXI.Container();
        this.graphics = new PIXI.Graphics();
        this.headerBg = new PIXI.Graphics();
        this.minimap = new PIXI.Graphics();
        this.titleText = new PIXI.Text('REFERENCE', { fontFamily: 'Inter', fontSize: 12, fontWeight: '700', fill: 0xE5E7EB });
        this.unitText = new PIXI.Text('(FT)', { fontFamily: 'JetBrains Mono', fontSize: 10, fill: 0x94A3B8 });
        this.scaleText = new PIXI.Text('1:100', { fontFamily: 'JetBrains Mono', fontSize: 11, fontWeight: '600', fill: 0xE2E8F0 });
        this.depthLabelText = new PIXI.Text('DEPTH', { fontFamily: 'Inter', fontSize: 10, fontWeight: '600', fill: 0x94A3B8 });
        this.container.addChild(this.graphics, this.headerBg, this.minimap, this.titleText, this.unitText, this.scaleText, this.depthLabelText);
    }

    private getLabel(): PIXI.Text {
        if (this.activeLabelCount < this.labelPool.length) {
            const label = this.labelPool[this.activeLabelCount];
            label.visible = true;
            this.activeLabelCount += 1;
            return label;
        }
        const label = new PIXI.Text('', labelStyle);
        this.labelPool.push(label);
        this.container.addChild(label);
        this.activeLabelCount += 1;
        return label;
    }

    private hideUnusedLabels() {
        for (let i = this.activeLabelCount; i < this.labelPool.length; i += 1) this.labelPool[i].visible = false;
        this.activeLabelCount = 0;
    }

    public render(viewport: ViewportState, canvasHeight: number, fullDepthFrom = viewport.depthFrom, fullDepthTo = viewport.depthTo, unitSystem: 'ft' | 'm' | null = null, wellName?: string) {
        renderDepthTrackBackground(this.graphics, this.headerBg, canvasHeight);
        updateHeaderLabels(this.titleText, this.unitText, this.scaleText, this.depthLabelText, viewport, unitSystem, wellName);
        renderDepthLabels(this.graphics, viewport, canvasHeight, () => this.getLabel(), () => this.hideUnusedLabels(), unitSystem);
        renderMinimap(this.minimap, viewport, fullDepthFrom, fullDepthTo, canvasHeight);
    }
}
