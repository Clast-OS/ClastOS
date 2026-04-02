import * as PIXI from 'pixi.js';
import { DEPTH_TRACK_WIDTH, HEADER_HEIGHT, MINIMAP_WIDTH } from './DepthTrackConstants';

export function renderDepthTrackBackground(graphics: PIXI.Graphics, headerBg: PIXI.Graphics, canvasHeight: number) {
    graphics.clear();
    headerBg.clear();
    graphics.beginFill(0x0F172A, 0.95);
    graphics.drawRect(0, HEADER_HEIGHT, DEPTH_TRACK_WIDTH - MINIMAP_WIDTH, canvasHeight - HEADER_HEIGHT);
    graphics.endFill();
    headerBg.beginFill(0x121826);
    headerBg.lineStyle(1, 0x2D3748, 1);
    headerBg.drawRect(0, 0, DEPTH_TRACK_WIDTH, HEADER_HEIGHT);
    headerBg.endFill();
    const headerWidth = DEPTH_TRACK_WIDTH - MINIMAP_WIDTH;
    const titleHeight = 32;
    const scaleHeight = 24;
    headerBg.beginFill(0x0F172A);
    headerBg.drawRect(0, 0, headerWidth, titleHeight);
    headerBg.endFill();
    headerBg.beginFill(0x111827);
    headerBg.drawRect(0, titleHeight, headerWidth, scaleHeight);
    headerBg.endFill();
    headerBg.lineStyle(1, 0x233042, 1);
    headerBg.moveTo(0, titleHeight);
    headerBg.lineTo(DEPTH_TRACK_WIDTH, titleHeight);
    headerBg.moveTo(0, titleHeight + scaleHeight);
    headerBg.lineTo(DEPTH_TRACK_WIDTH, titleHeight + scaleHeight);
    headerBg.lineStyle(1, 0x3B82F6, 0.8);
    headerBg.moveTo(DEPTH_TRACK_WIDTH - MINIMAP_WIDTH - 1, 0);
    headerBg.lineTo(DEPTH_TRACK_WIDTH - MINIMAP_WIDTH - 1, canvasHeight);
}
