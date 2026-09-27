import * as PIXI from 'pixi.js';
import { HEADER_HEIGHT, DEPTH_TRACK_WIDTH } from './DepthTrack';
import type { FormationTop } from '../../lib/formationTopsApi';
import { resolvePixiColor } from './curveTrackUtils';
import type { RenderTrack } from './types';

type FlattenedTrack = RenderTrack & { panelId: string };

export function renderFormationTops(
    graphics: PIXI.Graphics,
    labelsContainer: PIXI.Container,
    tops: FormationTop[],
    flattenedTracks: FlattenedTrack[],
    viewport: { depthFrom: number; depthTo: number; pixelsPerUnit: number },
): void {
    graphics.clear();
    labelsContainer.removeChildren();
    if (!tops?.length) return;
    const { depthFrom, depthTo, pixelsPerUnit } = viewport;
    let totalWidth = DEPTH_TRACK_WIDTH;
    if (flattenedTracks.length > 0) {
        const last = flattenedTracks[flattenedTracks.length - 1];
        totalWidth = last.x + last.width;
    }
    const colors: Record<string, number> = { high: 0x22C55E, medium: 0xF59E0B, low: 0xEF4444 };
    const labelStyle = new PIXI.TextStyle({ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, fill: '#FFFFFF', fontWeight: '500' });
    // Pixi runs outside the DOM cascade and cannot parse var(): resolve once per render.
    const depthFill = resolvePixiColor('var(--color-text-secondary)');
    for (const top of tops) {
        const depth = top.top_depth_md;
        if (depth < depthFrom || depth > depthTo) continue;
        const y = HEADER_HEIGHT + (depth - depthFrom) * pixelsPerUnit;
        const color = colors[top.confidence] || 0xF59E0B;
        graphics.lineStyle(1, color, 0.8).moveTo(DEPTH_TRACK_WIDTH, y).lineTo(totalWidth, y);
        const nameText = new PIXI.Text(top.formation_name, labelStyle);
        nameText.x = DEPTH_TRACK_WIDTH + 8;
        nameText.y = y - 6;
        labelsContainer.addChild(nameText);
        const depthText = new PIXI.Text(`${depth.toFixed(1)}m`, { ...labelStyle, fontSize: 9, fill: depthFill });
        depthText.x = DEPTH_TRACK_WIDTH + 8 + nameText.width + 8;
        depthText.y = y - 5;
        labelsContainer.addChild(depthText);
    }
}
