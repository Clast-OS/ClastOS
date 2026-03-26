import * as PIXI from 'pixi.js';
import type { ViewportState } from './types';

export const DEPTH_TRACK_WIDTH = 80;
export const HEADER_HEIGHT = 108;
const MINIMAP_WIDTH = 8;

const labelStyle = new PIXI.TextStyle({
    fontFamily: 'JetBrains Mono',
    fontSize: 11,
    fontWeight: '600',
    fill: 0xE2E8F0,
});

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

        this.titleText = new PIXI.Text('REFERENCE', {
            fontFamily: 'Inter',
            fontSize: 12,
            fontWeight: '700',
            fill: 0xE5E7EB,
        });
        this.unitText = new PIXI.Text('(FT)', {
            fontFamily: 'JetBrains Mono',
            fontSize: 10,
            fill: 0x94A3B8,
        });
        this.scaleText = new PIXI.Text('1:100', {
            fontFamily: 'JetBrains Mono',
            fontSize: 11,
            fontWeight: '600',
            fill: 0xE2E8F0,
        });
        this.depthLabelText = new PIXI.Text('DEPTH', {
            fontFamily: 'Inter',
            fontSize: 10,
            fontWeight: '600',
            fill: 0x94A3B8,
        });

        this.container.addChild(this.graphics);
        this.container.addChild(this.headerBg);
        this.container.addChild(this.minimap);
        this.container.addChild(this.titleText);
        this.container.addChild(this.unitText);
        this.container.addChild(this.scaleText);
        this.container.addChild(this.depthLabelText);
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
        for (let index = this.activeLabelCount; index < this.labelPool.length; index += 1) {
            this.labelPool[index].visible = false;
        }
        this.activeLabelCount = 0;
    }

    public render(
        viewport: ViewportState,
        canvasHeight: number,
        fullDepthFrom = viewport.depthFrom,
        fullDepthTo = viewport.depthTo,
        unitSystem: 'ft' | 'm' | null = null,
    ) {
        this.graphics.clear();
        this.headerBg.clear();
        this.minimap.clear();
        this.activeLabelCount = 0;

        this.graphics.beginFill(0x0F172A, 0.95);
        this.graphics.drawRect(0, HEADER_HEIGHT, DEPTH_TRACK_WIDTH - MINIMAP_WIDTH, canvasHeight - HEADER_HEIGHT);
        this.graphics.endFill();

        this.headerBg.beginFill(0x121826);
        this.headerBg.lineStyle(1, 0x2D3748, 1);
        this.headerBg.drawRect(0, 0, DEPTH_TRACK_WIDTH, HEADER_HEIGHT);
        this.headerBg.endFill();
        const headerWidth = DEPTH_TRACK_WIDTH - MINIMAP_WIDTH;
        const titleHeight = 32;
        const scaleHeight = 24;
        this.headerBg.beginFill(0x0F172A);
        this.headerBg.drawRect(0, 0, headerWidth, titleHeight);
        this.headerBg.endFill();
        this.headerBg.beginFill(0x111827);
        this.headerBg.drawRect(0, titleHeight, headerWidth, scaleHeight);
        this.headerBg.endFill();

        this.headerBg.lineStyle(1, 0x233042, 1);
        this.headerBg.moveTo(0, titleHeight);
        this.headerBg.lineTo(DEPTH_TRACK_WIDTH, titleHeight);
        this.headerBg.moveTo(0, titleHeight + scaleHeight);
        this.headerBg.lineTo(DEPTH_TRACK_WIDTH, titleHeight + scaleHeight);
        this.headerBg.lineStyle(1, 0x3B82F6, 0.8);
        this.headerBg.moveTo(DEPTH_TRACK_WIDTH - MINIMAP_WIDTH - 1, 0);
        this.headerBg.lineTo(DEPTH_TRACK_WIDTH - MINIMAP_WIDTH - 1, canvasHeight);

        this.titleText.text = 'REFERENCE';
        this.titleText.x = 8;
        this.titleText.y = 8;
        this.unitText.text = unitSystem ? `(${unitSystem.toUpperCase()})` : '(--)';
        this.unitText.x = this.titleText.x + this.titleText.width + 6;
        this.unitText.y = 10;

        const pixelsPerInch = 96;
        const pixelsPerCm = pixelsPerInch / 2.54;
        const pixelsPerReference = unitSystem === 'm' ? pixelsPerCm : pixelsPerInch;
        const unitsPerReference = unitSystem === 'm' ? 100 : unitSystem === 'ft' ? 12 : 1;
        const rawScale = (pixelsPerReference / Math.max(viewport.pixelsPerUnit, 0.001)) * unitsPerReference;
        const roundedScale = rawScale < 10 ? Math.round(rawScale) : Math.round(rawScale / 10) * 10;
        const scaleRatio = Math.max(1, roundedScale);
        this.scaleText.text = `1:${scaleRatio}`;
        this.scaleText.x = 8;
        this.scaleText.y = titleHeight + 6;

        this.depthLabelText.x = Math.max(0, (headerWidth - this.depthLabelText.width) / 2);
        this.depthLabelText.y = titleHeight + scaleHeight + 10;

        let interval = 1000;
        if (viewport.pixelsPerUnit > 10) interval = 1;
        else if (viewport.pixelsPerUnit > 1) interval = 10;
        else if (viewport.pixelsPerUnit > 0.1) interval = 100;

        let depth = Math.ceil(viewport.depthFrom / interval) * interval;
        while (depth <= viewport.depthTo) {
            const y = HEADER_HEIGHT + (depth - viewport.depthFrom) * viewport.pixelsPerUnit;

            if (y > HEADER_HEIGHT && y < canvasHeight) {
                this.graphics.lineStyle(1, 0x233042, 1);
                this.graphics.moveTo(40, y);
                this.graphics.lineTo(DEPTH_TRACK_WIDTH - MINIMAP_WIDTH - 6, y);

                const label = this.getLabel();
                label.text = depth.toFixed(0);
                const labelAreaWidth = DEPTH_TRACK_WIDTH - MINIMAP_WIDTH;
                label.x = Math.max(0, (labelAreaWidth - label.width) / 2);
                label.y = y - 6;
            }

            depth += interval;
        }

        const fullDepthSpan = Math.max(fullDepthTo - fullDepthFrom, 1);
        const viewTopRatio = (viewport.depthFrom - fullDepthFrom) / fullDepthSpan;
        const viewBottomRatio = (viewport.depthTo - fullDepthFrom) / fullDepthSpan;
        const minimapX = DEPTH_TRACK_WIDTH - MINIMAP_WIDTH;
        const minimapY = HEADER_HEIGHT;
        const minimapHeight = canvasHeight - HEADER_HEIGHT;

        this.minimap.beginFill(0x111827);
        this.minimap.drawRect(minimapX, minimapY, MINIMAP_WIDTH, minimapHeight);
        this.minimap.endFill();

        this.minimap.beginFill(0x3B82F6, 0.55);
        this.minimap.drawRect(
            minimapX,
            minimapY + minimapHeight * viewTopRatio,
            MINIMAP_WIDTH,
            Math.max(4, minimapHeight * (viewBottomRatio - viewTopRatio)),
        );
        this.minimap.endFill();

        this.hideUnusedLabels();
    }
}
