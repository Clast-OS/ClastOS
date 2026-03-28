import * as PIXI from 'pixi.js';
import type { ViewportState } from './types';
import type { FormationTop } from '../../lib/formationTopsApi';
import { DEPTH_TRACK_WIDTH, HEADER_HEIGHT } from './DepthTrack';
import type { FlattenedTrack } from './canvasEngineTypes';

const CONFIDENCE_COLORS: Record<string, number> = {
    high: 0x22C55E,
    medium: 0xF59E0B,
    low: 0xEF4444,
};

const LABEL_STYLE = new PIXI.TextStyle({
    fontFamily: 'JetBrains Mono, monospace',
    fontSize: 10,
    fill: '#FFFFFF',
    fontWeight: '500',
});

export function renderFormationTops(
    formationTopsGraphics: PIXI.Graphics,
    formationLabelsContainer: PIXI.Container,
    formationTops: FormationTop[],
    flattenedTracks: FlattenedTrack[],
    primaryViewport: { viewport: ViewportState } | null,
): void {
    formationTopsGraphics.clear();
    formationLabelsContainer.removeChildren();

    if (!primaryViewport || !formationTops?.length) {
        return;
    }

    const { depthFrom, depthTo, pixelsPerUnit } = primaryViewport.viewport;

    let totalWidth = DEPTH_TRACK_WIDTH;
    if (flattenedTracks.length > 0) {
        const lastTrack = flattenedTracks[flattenedTracks.length - 1];
        totalWidth = lastTrack.x + lastTrack.width;
    }

    for (const top of formationTops) {
        const depth = top.top_depth_md;
        if (depth < depthFrom || depth > depthTo) {
            continue;
        }

        const y = HEADER_HEIGHT + (depth - depthFrom) * pixelsPerUnit;
        const color = CONFIDENCE_COLORS[top.confidence] ?? 0xF59E0B;

        formationTopsGraphics.lineStyle(1, color, 0.8);
        formationTopsGraphics.moveTo(DEPTH_TRACK_WIDTH, y);
        formationTopsGraphics.lineTo(totalWidth, y);

        const labelText = new PIXI.Text(top.formation_name, LABEL_STYLE);
        labelText.x = DEPTH_TRACK_WIDTH + 8;
        labelText.y = y - 6;
        formationLabelsContainer.addChild(labelText);

        const depthText = new PIXI.Text(`${depth.toFixed(1)}m`, {
            ...LABEL_STYLE,
            fontSize: 9,
            fill: '#94A3B8',
        });
        depthText.x = DEPTH_TRACK_WIDTH + 8 + labelText.width + 8;
        depthText.y = y - 5;
        formationLabelsContainer.addChild(depthText);
    }
}
