import * as PIXI from 'pixi.js';
import { HEADER_HEIGHT } from './DepthTrack';
import { findNearestDepth, valueToPixel } from './viewportUtils';
import type { TrackHeaderTemplate } from './models';
import type { CurveData, RenderTrack, ViewportState } from './types';

const TRACK_TITLE_HEIGHT = 18;
const CURVE_HIT_DISTANCE = 8;
const isInvalidSample = (value: number | null | undefined) =>
    value === null
    || value === undefined
    || Number.isNaN(value)
    || value === -9999
    || value === -999.25;

const interpolateValueAtDepth = (
    depths: number[],
    values: Array<number | null | undefined>,
    targetDepth: number,
): number | null => {
    if (depths.length === 0) {
        return null;
    }
    const ascending = depths[0] <= depths[depths.length - 1];
    const minDepth = ascending ? depths[0] : depths[depths.length - 1];
    const maxDepth = ascending ? depths[depths.length - 1] : depths[0];
    if (targetDepth < minDepth || targetDepth > maxDepth) {
        return null;
    }

    let low = 0;
    let high = depths.length - 1;

    while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        const midDepth = depths[mid];
        if (midDepth === targetDepth) {
            const exact = values[mid];
            return isInvalidSample(exact) ? null : (exact as number);
        }
        const goRight = ascending ? midDepth < targetDepth : midDepth > targetDepth;
        if (goRight) {
            low = mid + 1;
        } else {
            high = mid - 1;
        }
    }

    const lowerIndex = Math.max(0, Math.min(high, depths.length - 1));
    const upperIndex = Math.max(0, Math.min(low, depths.length - 1));
    if (lowerIndex === upperIndex) {
        const exact = values[lowerIndex];
        return isInvalidSample(exact) ? null : (exact as number);
    }

    const lowerValue = values[lowerIndex];
    const upperValue = values[upperIndex];
    if (isInvalidSample(lowerValue) || isInvalidSample(upperValue)) {
        return null;
    }

    const lowerDepth = depths[lowerIndex];
    const upperDepth = depths[upperIndex];
    const span = upperDepth - lowerDepth;
    if (span === 0) {
        return lowerValue as number;
    }
    const t = (targetDepth - lowerDepth) / span;
    return (lowerValue as number) + t * ((upperValue as number) - (lowerValue as number));
};

interface HeaderTemplateConfig {
    rowStart: number;
    rowHeight: number;
    showLiveValue: boolean;
    showBadges: boolean;
}

const HEADER_TEMPLATES: Record<TrackHeaderTemplate, HeaderTemplateConfig> = {
    classic: {
        rowStart: 22,
        rowHeight: 28,
        showLiveValue: true,
        showBadges: true,
    },
    compact: {
        rowStart: 22,
        rowHeight: 24,
        showLiveValue: true,
        showBadges: true,
    },
};

interface Point {
    x: number;
    y: number;
}

const valueStyle = new PIXI.TextStyle({
    fontFamily: 'JetBrains Mono',
    fontSize: 10,
    fill: 0xE2E8F0,
});

const panelStyle = new PIXI.TextStyle({
    fontFamily: 'Inter',
    fontSize: 9,
    fontWeight: '600',
    fill: 0x64748B,
    letterSpacing: 1.2,
});

const createCurveLabelStyle = (color: number, fontSize?: number, fontWeight?: string, fontStyle?: string) => new PIXI.TextStyle({
    fontFamily: 'Inter',
    fontSize: fontSize ?? 11,
    fontWeight: (fontWeight ?? '600') as PIXI.TextStyleFontWeight,
    fontStyle: (fontStyle ?? 'normal') as PIXI.TextStyleFontStyle,
    fill: color,
});

const createCurveMonoStyle = (color: number) => new PIXI.TextStyle({
    fontFamily: 'JetBrains Mono',
    fontSize: 9,
    fill: color,
});

const formatScaleValue = (value: number): string => {
    if (!Number.isFinite(value)) {
        return '-';
    }

    if (Math.abs(value) >= 100) {
        return value.toFixed(0);
    }

    if (Math.abs(value) >= 10) {
        return value.toFixed(1);
    }

    return value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
};

const formatLiveValue = (value: number): string => {
    if (!Number.isFinite(value)) {
        return '-';
    }

    if (Math.abs(value) >= 100) {
        return value.toFixed(1);
    }

    return value.toFixed(2);
};

const resolveGridInterval = (pixelsPerUnit: number): number => {
    if (pixelsPerUnit > 10) return 1;
    if (pixelsPerUnit > 1) return 10;
    if (pixelsPerUnit > 0.1) return 100;
    return 1000;
};

const isBrightColor = (color: number): boolean => {
    const r = (color >> 16) & 0xff;
    const g = (color >> 8) & 0xff;
    const b = color & 0xff;
    const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    return luminance > 0.6;
};

const readableTextColor = (color: number): number => (isBrightColor(color) ? 0x0F172A : 0xE2E8F0);

const distanceToSegment = (point: Point, start: Point, end: Point): number => {
    const dx = end.x - start.x;
    const dy = end.y - start.y;

    if (dx === 0 && dy === 0) {
        return Math.hypot(point.x - start.x, point.y - start.y);
    }

    const t = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / (dx * dx + dy * dy)));
    const projectionX = start.x + t * dx;
    const projectionY = start.y + t * dy;

    return Math.hypot(point.x - projectionX, point.y - projectionY);
};

export class CurveTrack {
    public container: PIXI.Container;
    private headerBg: PIXI.Graphics;
    private gridGraphics: PIXI.Graphics;
    private headerContainer: PIXI.Container;
    private curveGraphics = new Map<string, PIXI.Graphics>();
    private fillGraphics = new Map<string, PIXI.Graphics>();
    private renderedPoints = new Map<string, Point[]>();
    private currentTrack: RenderTrack | null = null;

    constructor() {
        this.container = new PIXI.Container();
        this.container.sortableChildren = true;
        this.headerBg = new PIXI.Graphics();
        this.gridGraphics = new PIXI.Graphics();
        this.headerContainer = new PIXI.Container();

        this.headerBg.zIndex = 0;
        this.gridGraphics.zIndex = 1;
        this.headerContainer.zIndex = 4;

        this.container.addChild(this.headerBg);
        this.container.addChild(this.gridGraphics);
        this.container.addChild(this.headerContainer);
    }

    public setTrack(track: RenderTrack) {
        this.currentTrack = track;
        this.container.x = track.x;
    }

    public hitTest(localX: number, localY: number): { curveInstanceId: string | null; trackId: string | null; subItem?: 'curve' | 'shading' } {
        if (!this.currentTrack) {
            return { curveInstanceId: null, trackId: null };
        }
        const template = HEADER_TEMPLATES[this.currentTrack.headerTemplate ?? 'classic'];

        if (localX < 0 || localX > this.currentTrack.width) {
            return { curveInstanceId: null, trackId: null };
        }

        if (localY <= HEADER_HEIGHT) {
            if (localY < template.rowStart) {
                return { curveInstanceId: null, trackId: this.currentTrack.trackId };
            }

            const activeShadings = this.currentTrack.curves
                .filter((c) => c.fill && c.fill.mode !== 'none')
                .sort((left, right) => {
                    const leftOrder = left.fill?.order ?? Number.MAX_SAFE_INTEGER;
                    const rightOrder = right.fill?.order ?? Number.MAX_SAFE_INTEGER;
                    if (leftOrder !== rightOrder) {
                        return leftOrder - rightOrder;
                    }
                    return left.instanceId.localeCompare(right.instanceId);
                });
            const shadingAreaHeight = activeShadings.length * 21;

            if (localY < template.rowStart + shadingAreaHeight) {
                const shadeIndex = Math.floor((localY - template.rowStart) / 21);
                const targetShade = activeShadings[shadeIndex];
                return {
                    curveInstanceId: targetShade?.instanceId ?? null,
                    trackId: this.currentTrack.trackId,
                    subItem: 'shading',
                };
            }

            const curveAreaY = localY - (template.rowStart + shadingAreaHeight);
            const curveIndex = Math.floor(curveAreaY / template.rowHeight);
            const targetCurve = this.currentTrack.curves[curveIndex];
            return {
                curveInstanceId: targetCurve?.instanceId ?? null,
                trackId: this.currentTrack.trackId,
                subItem: 'curve',
            };
        }

        const point = { x: localX, y: localY };
        let nearestCurveId: string | null = null;
        let nearestDistance = Number.POSITIVE_INFINITY;

        this.renderedPoints.forEach((points, instanceId) => {
            for (let index = 1; index < points.length; index += 1) {
                const distance = distanceToSegment(point, points[index - 1], points[index]);
                if (distance < nearestDistance) {
                    nearestDistance = distance;
                    nearestCurveId = instanceId;
                }
            }
        });

        if (nearestCurveId && nearestDistance <= CURVE_HIT_DISTANCE) {
            return {
                curveInstanceId: nearestCurveId,
                trackId: this.currentTrack.trackId,
                subItem: 'curve',
            };
        }

        return {
            curveInstanceId: null,
            trackId: this.currentTrack.trackId,
        };
    }

    public render(
        viewport: ViewportState,
        track: RenderTrack,
        curveDataMap: Map<string, CurveData>,
        canvasHeight: number,
        cursorDepth: number | null,
        isSelected: boolean,
        unitSystem: 'ft' | 'm' | null = null,
        selectedCurveInstanceId: string | null = null,
        selectedCurveInstanceIds: Set<string> | null = null,
    ) {
        this.setTrack(track);
        const template = HEADER_TEMPLATES[track.headerTemplate ?? 'classic'];
        this.headerBg.clear();
        this.gridGraphics.clear();
        this.headerContainer.removeChildren().forEach((child) => child.destroy());
        this.renderedPoints.clear();
        this.fillGraphics.forEach((graphics) => graphics.clear());

        if (track.trackType === 'depth') {
            const headerWidth = track.width;
            const titleHeight = 32;
            const scaleHeight = 24;

            this.gridGraphics.beginFill(0x0F172A, 0.95);
            this.gridGraphics.drawRect(0, HEADER_HEIGHT, track.width, canvasHeight - HEADER_HEIGHT);
            this.gridGraphics.endFill();

            this.headerBg.beginFill(0x121826);
            this.headerBg.lineStyle(1, isSelected ? 0x3B82F6 : 0x2D3748, isSelected ? 0.6 : 1);
            this.headerBg.drawRect(0, 0, track.width, HEADER_HEIGHT);
            this.headerBg.endFill();
            this.headerBg.beginFill(0x0F172A);
            this.headerBg.drawRect(0, 0, headerWidth, titleHeight);
            this.headerBg.endFill();
            this.headerBg.beginFill(0x111827);
            this.headerBg.drawRect(0, titleHeight, headerWidth, scaleHeight);
            this.headerBg.endFill();
            this.headerBg.lineStyle(1, 0x233042, 1);
            this.headerBg.moveTo(0, titleHeight);
            this.headerBg.lineTo(track.width, titleHeight);
            this.headerBg.moveTo(0, titleHeight + scaleHeight);
            this.headerBg.lineTo(track.width, titleHeight + scaleHeight);

            const titleText = new PIXI.Text('REFERENCE', panelStyle);
            titleText.position.set(8, 8);
            this.headerContainer.addChild(titleText);

            const unitText = new PIXI.Text(unitSystem ? `(${unitSystem.toUpperCase()})` : '(--)', createCurveMonoStyle(0x94A3B8));
            unitText.position.set(titleText.x + titleText.width + 6, 10);
            this.headerContainer.addChild(unitText);

            const pixelsPerInch = 96;
            const pixelsPerCm = pixelsPerInch / 2.54;
            const pixelsPerReference = unitSystem === 'm' ? pixelsPerCm : pixelsPerInch;
            const unitsPerReference = unitSystem === 'm' ? 100 : unitSystem === 'ft' ? 12 : 1;
            const rawScale = (pixelsPerReference / Math.max(viewport.pixelsPerUnit, 0.001)) * unitsPerReference;
            const roundedScale = rawScale < 10 ? Math.round(rawScale) : Math.round(rawScale / 10) * 10;
            const scaleRatio = Math.max(1, roundedScale);
            const scaleText = new PIXI.Text(`1:${scaleRatio}`, createCurveMonoStyle(0xE2E8F0));
            scaleText.position.set(8, titleHeight + 6);
            this.headerContainer.addChild(scaleText);

            const depthLabel = new PIXI.Text('DEPTH', createCurveLabelStyle(0x94A3B8, 10, '600'));
            depthLabel.position.set(Math.max(0, (headerWidth - depthLabel.width) / 2), titleHeight + scaleHeight + 10);
            this.headerContainer.addChild(depthLabel);

            const interval = resolveGridInterval(viewport.pixelsPerUnit);
            let depth = Math.ceil(viewport.depthFrom / interval) * interval;
            while (depth <= viewport.depthTo) {
                const y = HEADER_HEIGHT + (depth - viewport.depthFrom) * viewport.pixelsPerUnit;
                if (y > HEADER_HEIGHT && y < canvasHeight) {
                    this.gridGraphics.lineStyle(1, 0x233042, 1);
                    this.gridGraphics.moveTo(40, y);
                    this.gridGraphics.lineTo(track.width - 6, y);
                    const label = new PIXI.Text(depth.toFixed(0), createCurveMonoStyle(0xE2E8F0));
                    label.position.set(Math.max(0, (track.width - label.width) / 2), y - 6);
                    this.headerContainer.addChild(label);
                }
                depth += interval;
            }

            return;
        }

        this.headerBg.beginFill(0x161B22);
        this.headerBg.lineStyle(1, isSelected ? 0x3B82F6 : 0x2D3748, isSelected ? 0.55 : 0.9);
        this.headerBg.drawRect(0, 0, track.width, HEADER_HEIGHT);
        this.headerBg.endFill();

        this.headerBg.lineStyle(1, 0x233042, 1);
        this.headerBg.moveTo(0, TRACK_TITLE_HEIGHT);
        this.headerBg.lineTo(track.width, TRACK_TITLE_HEIGHT);

        const panelLabel = new PIXI.Text((track.label ?? '').toUpperCase(), panelStyle);
        panelLabel.position.set(8, 5);
        this.headerContainer.addChild(panelLabel);

        const gridConfig = track.grid ?? { vertical: 'major', horizontal: true };
        // Z-index scheme: fill below grid, grid below curves by default.
        const baseCurveZ = 10;
        const maxCurveZ = baseCurveZ + track.curves.length * 2 + 1;
        this.gridGraphics.zIndex = gridConfig.gridZOrder === 'above' ? maxCurveZ + 5 : baseCurveZ - 1;
        this.headerContainer.zIndex = maxCurveZ + 100;
        if (gridConfig.vertical !== 'none') {
            const scaleCurve = track.curves.find((curve) => Number.isFinite(curve.scaleMin) && Number.isFinite(curve.scaleMax)) ?? track.curves[0];
            const isLogScale = track.curves.some((curve) => curve.scaleType === 'log');
            let positions: number[] = [];
            if (gridConfig.vertical === 'minor') {
                if (isLogScale && scaleCurve) {
                    const logMin = Math.log10(Math.max(scaleCurve.scaleMin, 1e-6));
                    const logMax = Math.log10(Math.max(scaleCurve.scaleMax, 1e-6));
                    const minExp = Math.floor(logMin);
                    const maxExp = Math.ceil(logMax);
                    const ticks: number[] = [];
                    for (let exp = minExp; exp <= maxExp; exp += 1) {
                        for (let mult = 1; mult < 10; mult += 1) {
                            const value = mult * Math.pow(10, exp);
                            const logValue = Math.log10(value);
                            const ratio = (logValue - logMin) / (logMax - logMin);
                            if (ratio > 0 && ratio < 1) {
                                ticks.push(ratio);
                            }
                        }
                    }
                    positions = ticks;
                } else {
                    positions = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
                }
            } else if (gridConfig.vertical === 'custom') {
                const divisions = Math.max(2, Math.min(12, gridConfig.verticalDivisions ?? 4));
                positions = Array.from({ length: divisions - 1 }, (_, idx) => (idx + 1) / divisions);
            } else {
                if (isLogScale && scaleCurve) {
                    const logMin = Math.log10(Math.max(scaleCurve.scaleMin, 1e-6));
                    const logMax = Math.log10(Math.max(scaleCurve.scaleMax, 1e-6));
                    const minExp = Math.floor(logMin);
                    const maxExp = Math.ceil(logMax);
                    const ticks: number[] = [];
                    for (let exp = minExp; exp <= maxExp; exp += 1) {
                        const value = Math.pow(10, exp);
                        const logValue = Math.log10(value);
                        const ratio = (logValue - logMin) / (logMax - logMin);
                        if (ratio > 0 && ratio < 1) {
                            ticks.push(ratio);
                        }
                    }
                    positions = ticks.length > 0 ? ticks : [0.25, 0.5, 0.75];
                } else {
                    positions = [0.25, 0.5, 0.75];
                }
            }

            if (scaleCurve?.scaleReversed) {
                positions = positions.map((value) => 1 - value);
            }
            this.gridGraphics.lineStyle(1, 0x1E2530, gridConfig.vertical === 'minor' ? 0.6 : 1);
            positions.forEach((position) => {
                const gridX = track.width * position;
                this.gridGraphics.moveTo(gridX, HEADER_HEIGHT);
                this.gridGraphics.lineTo(gridX, canvasHeight);
            });
        }

        if (gridConfig.horizontal) {
            const interval = gridConfig.horizontalInterval && Number.isFinite(gridConfig.horizontalInterval)
                ? gridConfig.horizontalInterval
                : resolveGridInterval(viewport.pixelsPerUnit);
            let depth = Math.ceil(viewport.depthFrom / interval) * interval;
            while (depth <= viewport.depthTo) {
                const y = HEADER_HEIGHT + (depth - viewport.depthFrom) * viewport.pixelsPerUnit;
                if (y > HEADER_HEIGHT && y < canvasHeight) {
                    this.gridGraphics.lineStyle(1, 0x1E2530, 0.65);
                    this.gridGraphics.moveTo(0, y);
                    this.gridGraphics.lineTo(track.width, y);
                }
                depth += interval;
            }
        }

        this.gridGraphics.lineStyle(1, 0x233042, 1);
        this.gridGraphics.moveTo(track.width, HEADER_HEIGHT);
        this.gridGraphics.lineTo(track.width, canvasHeight);

        if (isSelected) {
            this.gridGraphics.lineStyle(1, 0x3B82F6, 0.45);
            this.gridGraphics.drawRect(0, HEADER_HEIGHT, track.width, canvasHeight - HEADER_HEIGHT);
        }

        let currentRowY = template.rowStart;
        
        // 1. Render explicit Shading Headers at the top
        const activeShadings = track.curves
            .filter((c) => c.fill && c.fill.mode !== 'none')
            .sort((left, right) => {
                const leftOrder = left.fill?.order ?? Number.MAX_SAFE_INTEGER;
                const rightOrder = right.fill?.order ?? Number.MAX_SAFE_INTEGER;
                if (leftOrder !== rightOrder) {
                    return leftOrder - rightOrder;
                }
                return left.instanceId.localeCompare(right.instanceId);
            });
        activeShadings.forEach((curve) => {
            const fill = curve.fill!;
            const posColor = Number.parseInt((fill.positiveColor ?? fill.color ?? curve.color).replace('#', ''), 16);
            const negColor = Number.parseInt((fill.negativeColor ?? fill.color ?? curve.color).replace('#', ''), 16);
            const fillOpacity = Math.min(0.6, (fill.opacity ?? 0.2) + 0.2);
            const labelColor = readableTextColor(posColor);

            const shadeBlock = new PIXI.Graphics();
            if (fill.mode === 'between' || fill.mode === 'reference') {
                shadeBlock.beginFill(posColor, fillOpacity);
                shadeBlock.drawRect(0, currentRowY, track.width / 2, 20);
                shadeBlock.endFill();
                shadeBlock.beginFill(negColor, fillOpacity);
                shadeBlock.drawRect(track.width / 2, currentRowY, track.width / 2, 20);
                shadeBlock.endFill();
            } else {
                shadeBlock.beginFill(posColor, fillOpacity);
                shadeBlock.drawRect(0, currentRowY, track.width, 20);
                shadeBlock.endFill();
            }
            this.headerContainer.addChild(shadeBlock);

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
                fontFamily: 'Inter',
                fontSize: fill.labelFontSize ?? 10,
                fill: labelColor,
                fontWeight: (fill.labelFontWeight ?? '500') as PIXI.TextStyleFontWeight,
                fontStyle: (fill.labelFontStyle ?? 'normal') as PIXI.TextStyleFontStyle,
            });
            labelText.position.set((track.width - labelText.width) / 2, currentRowY + 4);
            this.headerContainer.addChild(labelText);

            const border = new PIXI.Graphics();
            border.lineStyle(1, 0x2D3748, 1);
            border.moveTo(0, currentRowY + 20);
            border.lineTo(track.width, currentRowY + 20);
            this.headerContainer.addChild(border);

            currentRowY += 21;
        });

        track.curves.forEach((curve) => {
            const data = curveDataMap.get(curve.curveId);
            const rowTop = currentRowY;
            currentRowY += template.rowHeight;

            const color = Number.parseInt(curve.color.replace('#', ''), 16);
            const accentFill = new PIXI.Graphics();
            accentFill.beginFill(color, 0.14);
            accentFill.drawRoundedRect(6, rowTop - 2, track.width - 12, template.rowHeight - 2, 4);
            accentFill.endFill();
            this.headerContainer.addChild(accentFill);

            const scaleLine = new PIXI.Graphics();
            scaleLine.lineStyle(2, color, Math.max(0.75, curve.opacity));
            const scaleLineY = rowTop + Math.max(12, Math.floor(template.rowHeight / 2));
            scaleLine.moveTo(10, scaleLineY);
            scaleLine.lineTo(track.width - 10, scaleLineY);
            this.headerContainer.addChild(scaleLine);

            const nameText = new PIXI.Text(curve.displayName ?? curve.curveName, createCurveLabelStyle(color, curve.labelFontSize, curve.labelFontWeight, curve.labelFontStyle));
            nameText.position.set((track.width - nameText.width) / 2, rowTop - 1);
            this.headerContainer.addChild(nameText);

            const minText = new PIXI.Text(formatScaleValue(curve.scaleMin), createCurveMonoStyle(color));
            minText.position.set(10, rowTop + template.rowHeight - 9);
            this.headerContainer.addChild(minText);

            const unitText = new PIXI.Text(curve.unit ?? '', createCurveMonoStyle(color));
            unitText.position.set((track.width - unitText.width) / 2, rowTop + template.rowHeight - 9);
            this.headerContainer.addChild(unitText);

            const maxText = new PIXI.Text(formatScaleValue(curve.scaleMax), createCurveMonoStyle(color));
            maxText.position.set(track.width - maxText.width - 10, rowTop + template.rowHeight - 9);
            this.headerContainer.addChild(maxText);

            const liveValue = cursorDepth !== null && data
                ? data.value[findNearestDepth(data.depth, cursorDepth)] ?? null
                : null;
            if (template.showLiveValue && liveValue !== null && liveValue !== undefined) {
                const liveText = new PIXI.Text(
                    `${Number.isFinite(liveValue) ? formatLiveValue(liveValue) : '-'}`,
                    valueStyle,
                );
                liveText.position.set(track.width - liveText.width - 10, rowTop - 1);
                this.headerContainer.addChild(liveText);
            }

            if (template.showBadges) {
                // Badges disabled by request. Reserved for future use.
            }

            const curveIndex = track.curves.indexOf(curve);
            let graphics = this.curveGraphics.get(curve.instanceId);
            if (!graphics) {
                graphics = new PIXI.Graphics();
                this.container.addChild(graphics);
                this.curveGraphics.set(curve.instanceId, graphics);
            }
            // Curve line renders above its own fill
            graphics.zIndex = baseCurveZ + curveIndex * 2 + 1;

            graphics.clear();
            if (!curve.visible || !data) {
                return;
            }

            const isCurveSelected = selectedCurveInstanceIds?.has(curve.instanceId)
                ?? curve.instanceId === selectedCurveInstanceId;
            const renderWidth = isCurveSelected
                ? curve.lineWidth + 1
                : curve.lineWidth;
            graphics.lineStyle({
                width: renderWidth,
                color,
                alpha: curve.opacity,
                join: PIXI.LINE_JOIN.ROUND,
                cap: PIXI.LINE_CAP.ROUND,
            });

            const points: Point[] = [];
            let started = false;

            for (let sampleIndex = 0; sampleIndex < data.depth.length; sampleIndex += 1) {
                const depth = data.depth[sampleIndex];
                const value = data.value[sampleIndex];

                if (
                    value === null
                    || value === undefined
                    || Number.isNaN(value)
                    || value === -9999
                    || value === -999.25
                ) {
                    started = false;
                    continue;
                }

                if (depth < viewport.depthFrom || depth > viewport.depthTo) {
                    started = false;
                    continue;
                }

                const y = HEADER_HEIGHT + (depth - viewport.depthFrom) * viewport.pixelsPerUnit;
                if (y < HEADER_HEIGHT || y > canvasHeight) {
                    started = false;
                    continue;
                }

                const x = valueToPixel(
                    value,
                    curve.scaleMin,
                    curve.scaleMax,
                    track.width,
                    0,
                    curve.scaleType,
                    curve.scaleReversed,
                );

                if (!started) {
                    graphics.moveTo(x, y);
                    started = true;
                } else {
                    graphics.lineTo(x, y);
                }

                points.push({ x, y });
            }

            this.renderedPoints.set(curve.instanceId, points);
        });

        track.curves.forEach((curve) => {
            const fill = curve.fill;
            if (!fill || fill.mode === 'none') {
                return;
            }
            const points = this.renderedPoints.get(curve.instanceId);
            if (!points || points.length < 2) {
                return;
            }

            const fillCurveIndex = track.curves.indexOf(curve);
            let fillGraphic = this.fillGraphics.get(curve.instanceId);
            if (!fillGraphic) {
                fillGraphic = new PIXI.Graphics();
                this.container.addChild(fillGraphic);
                this.fillGraphics.set(curve.instanceId, fillGraphic);
            }
            // Fill renders below its own curve line
            const fillOrder = typeof fill.order === 'number' ? fill.order : fillCurveIndex;
            fillGraphic.zIndex = baseCurveZ - 2 + Math.min(Math.max(fillOrder, 0), 99) * 0.01;

            fillGraphic.clear();
            const posColor = Number.parseInt((fill.positiveColor ?? fill.color ?? curve.color).replace('#', ''), 16);
            const negColor = Number.parseInt((fill.negativeColor ?? fill.color ?? curve.color).replace('#', ''), 16);
            const fillOpacity = fill.opacity ?? 0.15;

            if (fill.mode === 'between') {
                const targetId = fill.targetCurveId;
                const targetCurve = targetId ? track.curves.find((item) => item.instanceId === targetId) : null;
                const targetData = targetCurve ? curveDataMap.get(targetCurve.curveId) : null;
                const primaryData = curveDataMap.get(curve.curveId);
                if (!targetCurve || !targetData || !primaryData) {
                    return;
                }

                // Build paired samples: { xPrimary, xTarget, y } preserving curve identity
                interface PairedSample { xPrimary: number; xTarget: number; y: number }
                const allSamples: PairedSample[] = [];

                for (let sampleIndex = 0; sampleIndex < primaryData.depth.length; sampleIndex += 1) {
                    const depth = primaryData.depth[sampleIndex];
                    const value = primaryData.value[sampleIndex];
                    if (
                        isInvalidSample(value)
                        || depth < viewport.depthFrom
                        || depth > viewport.depthTo
                    ) {
                        continue;
                    }

                    const targetValue = interpolateValueAtDepth(targetData.depth, targetData.value, depth);
                    if (targetValue === null) {
                        continue;
                    }

                    const y = HEADER_HEIGHT + (depth - viewport.depthFrom) * viewport.pixelsPerUnit;
                    if (y < HEADER_HEIGHT || y > canvasHeight) continue;

                    const xPrimary = valueToPixel(value as number, curve.scaleMin, curve.scaleMax, track.width, 0, curve.scaleType, curve.scaleReversed);
                    const xTarget = valueToPixel(targetValue as number, targetCurve.scaleMin, targetCurve.scaleMax, track.width, 0, targetCurve.scaleType, targetCurve.scaleReversed);
                    allSamples.push({ xPrimary, xTarget, y });
                }

                if (allSamples.length < 2) return;

                // Split into positive (primary > target) and negative (primary < target) polygons
                // with crossover interpolation
                type PolySegment = { points: Array<{ xA: number; xB: number; y: number }>; positive: boolean };
                const polySegments: PolySegment[] = [];

                let currentSegment: PolySegment | null = null;

                for (let i = 0; i < allSamples.length; i++) {
                    const s = allSamples[i];
                    const diff = s.xPrimary - s.xTarget;
                    const isPositive = diff >= 0;

                    if (currentSegment === null) {
                        currentSegment = { points: [{ xA: s.xPrimary, xB: s.xTarget, y: s.y }], positive: isPositive };
                        continue;
                    }

                    // Check for crossover
                    const prevS = allSamples[i - 1];
                    const prevDiff = prevS.xPrimary - prevS.xTarget;
                    const crossedOver = (prevDiff >= 0) !== (diff >= 0);

                    if (crossedOver && Math.abs(prevDiff - diff) > 0.001) {
                        // Interpolate crossover point
                        const t = prevDiff / (prevDiff - diff);
                        const crossY = prevS.y + t * (s.y - prevS.y);
                        const crossX = prevS.xPrimary + t * (s.xPrimary - prevS.xPrimary);

                        // Close current segment at crossover
                        currentSegment.points.push({ xA: crossX, xB: crossX, y: crossY });
                        polySegments.push(currentSegment);

                        // Start new segment from crossover
                        currentSegment = { points: [{ xA: crossX, xB: crossX, y: crossY }, { xA: s.xPrimary, xB: s.xTarget, y: s.y }], positive: isPositive };
                    } else {
                        currentSegment.points.push({ xA: s.xPrimary, xB: s.xTarget, y: s.y });
                    }
                }

                if (currentSegment && currentSegment.points.length >= 2) {
                    polySegments.push(currentSegment);
                }

                // Render each polygon segment
                polySegments.forEach((seg) => {
                    const fillColor = seg.positive ? posColor : negColor;
                    fillGraphic.beginFill(fillColor, fillOpacity);
                    // Walk down curve A (primary)
                    fillGraphic.moveTo(seg.points[0].xA, seg.points[0].y);
                    for (let i = 1; i < seg.points.length; i++) {
                        fillGraphic.lineTo(seg.points[i].xA, seg.points[i].y);
                    }
                    // Walk back up curve B (target)
                    for (let i = seg.points.length - 1; i >= 0; i--) {
                        fillGraphic.lineTo(seg.points[i].xB, seg.points[i].y);
                    }
                    fillGraphic.endFill();
                });
            } else {
                let boundaryX = 0;
                if (fill.mode === 'right') {
                    boundaryX = track.width;
                    fillGraphic.beginFill(posColor, fillOpacity);
                } else if (fill.mode === 'left') {
                    boundaryX = 0;
                    fillGraphic.beginFill(posColor, fillOpacity);
                } else if (fill.mode === 'reference') {
                    const refValue = fill.referenceValue ?? 0;
                    boundaryX = valueToPixel(
                        refValue,
                        curve.scaleMin,
                        curve.scaleMax,
                        track.width,
                        0,
                        curve.scaleType,
                        curve.scaleReversed,
                    );
                }

                if (fill.mode === 'reference') {
                    // Reference/baseline: split into positive/negative with crossover interpolation
                    type RefSegment = { pts: Point[]; positive: boolean };
                    const refSegments: RefSegment[] = [];
                    let currentRef: RefSegment | null = null;

                    for (let i = 0; i < points.length; i++) {
                        const pt = points[i];
                        const diff = pt.x - boundaryX;
                        const isPositive = diff >= 0;

                        if (currentRef === null) {
                            currentRef = { pts: [{ ...pt }], positive: isPositive };
                            continue;
                        }

                        const prevPt = points[i - 1];
                        const prevDiff = prevPt.x - boundaryX;
                        const crossedOver = (prevDiff >= 0) !== (diff >= 0);

                        if (crossedOver && Math.abs(prevDiff - diff) > 0.001) {
                            const t = prevDiff / (prevDiff - diff);
                            const crossY = prevPt.y + t * (pt.y - prevPt.y);
                            currentRef.pts.push({ x: boundaryX, y: crossY });
                            refSegments.push(currentRef);
                            currentRef = { pts: [{ x: boundaryX, y: crossY }, { ...pt }], positive: isPositive };
                        } else {
                            currentRef.pts.push({ ...pt });
                        }
                    }
                    if (currentRef && currentRef.pts.length >= 2) {
                        refSegments.push(currentRef);
                    }

                    refSegments.forEach((seg) => {
                        const fillColor = seg.positive ? posColor : negColor;
                        fillGraphic.beginFill(fillColor, fillOpacity);
                        fillGraphic.moveTo(boundaryX, seg.pts[0].y);
                        seg.pts.forEach((pt) => fillGraphic.lineTo(pt.x, pt.y));
                        fillGraphic.lineTo(boundaryX, seg.pts[seg.pts.length - 1].y);
                        fillGraphic.endFill();
                    });

                    // Draw baseline reference line
                    fillGraphic.lineStyle(2, posColor, 0.6);
                    fillGraphic.moveTo(boundaryX, HEADER_HEIGHT);
                    fillGraphic.lineTo(boundaryX, canvasHeight);
                } else {
                    fillGraphic.moveTo(boundaryX, points[0].y);
                    points.forEach((point) => {
                        fillGraphic.lineTo(point.x, point.y);
                    });
                    fillGraphic.lineTo(boundaryX, points[points.length - 1].y);
                    fillGraphic.endFill();
                }
            }
        });

        this.curveGraphics.forEach((graphics, instanceId) => {
            if (!track.curves.find((curve) => curve.instanceId === instanceId)) {
                this.container.removeChild(graphics);
                graphics.destroy();
                this.curveGraphics.delete(instanceId);
            }
        });

        this.fillGraphics.forEach((graphics, instanceId) => {
            if (!track.curves.find((curve) => curve.instanceId === instanceId && curve.fill && curve.fill.mode !== 'none')) {
                this.container.removeChild(graphics);
                graphics.destroy();
                this.fillGraphics.delete(instanceId);
            }
        });
    }
}
