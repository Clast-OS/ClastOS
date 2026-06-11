import * as PIXI from 'pixi.js';
import type { RenderTrack } from './types';
import { readableTextColor, resolvePixiColor } from './curveTrackUtils';
import type { HeaderTemplateConfig } from './curveTrackUtils';

export function renderShadingHeaders(
    headerContainer: PIXI.Container,
    track: RenderTrack,
    _template: HeaderTemplateConfig,
    startRowY: number,
): number {
    const activeShadings = track.curves
        .filter((c) => c.fill && c.fill.mode !== 'none' && !c.meta?.userNodeWellCanvasGuide)
        .sort((left, right) => {
            const leftOrder = left.fill?.order ?? Number.MAX_SAFE_INTEGER;
            const rightOrder = right.fill?.order ?? Number.MAX_SAFE_INTEGER;
            if (leftOrder !== rightOrder) return leftOrder - rightOrder;
            return left.instanceId.localeCompare(right.instanceId);
        });
    let currentRowY = startRowY;
    activeShadings.forEach((curve) => {
        const fill = curve.fill!;
        const posColor = resolvePixiColor(fill.positiveColor ?? fill.color ?? curve.color);
        const negColor = resolvePixiColor(fill.negativeColor ?? fill.color ?? curve.color);
        const fillOpacity = Math.min(0.6, (fill.opacity ?? 0.2) + 0.2);
        const labelColor = readableTextColor(posColor);
        const shadeBlock = new PIXI.Graphics();
        if (fill.mode === 'between' || fill.mode === 'reference') {
            shadeBlock.beginFill(posColor, fillOpacity).drawRect(0, currentRowY, track.width / 2, 20).endFill();
            shadeBlock.beginFill(negColor, fillOpacity).drawRect(track.width / 2, currentRowY, track.width / 2, 20).endFill();
        } else {
            shadeBlock.beginFill(posColor, fillOpacity).drawRect(0, currentRowY, track.width, 20).endFill();
        }
        headerContainer.addChild(shadeBlock);
        let labelStr = fill.displayName ?? curve.displayName ?? curve.curveName;
        if (!fill.displayName) {
            if (fill.mode === 'between' && fill.targetCurveId) {
                const target = track.curves.find((c) => c.instanceId === fill.targetCurveId);
                if (target) labelStr += `/${target.displayName ?? target.curveName}`;
            } else if (fill.mode === 'reference') {
                labelStr += '/Baseline';
            }
        }
        const labelText = new PIXI.Text(labelStr, {
            fontFamily: 'Inter', fontSize: fill.labelFontSize ?? 10, fill: labelColor,
            fontWeight: (fill.labelFontWeight ?? '500') as PIXI.TextStyleFontWeight,
            fontStyle: (fill.labelFontStyle ?? 'normal') as PIXI.TextStyleFontStyle,
        });
        labelText.position.set((track.width - labelText.width) / 2, currentRowY + 4);
        headerContainer.addChild(labelText);
        const border = new PIXI.Graphics();
        border.lineStyle(1, 0x2D3748, 1).moveTo(0, currentRowY + 20).lineTo(track.width, currentRowY + 20);
        headerContainer.addChild(border);
        currentRowY += 21;
    });
    return currentRowY;
}
