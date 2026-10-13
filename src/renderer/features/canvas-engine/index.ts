// ── canvas-engine public API ────────────────────────────────────────────────
// Import from this barrel, never from internal files directly.
// Internal modules (curveTrackUtils, crossplotUtils, curveTrackUtils) are private.

// Rendering engines
export { CanvasEngine } from './CanvasEngine';
export type { CurveDropTarget } from './CanvasEngine';
export { CurveTrack } from './CurveTrack';
export { DepthTrack, DEPTH_TRACK_WIDTH, HEADER_HEIGHT } from './DepthTrack';
export { CrossplotEngine } from './CrossplotEngine';

// Data model
export type {
    CanvasDocument,
    Panel,
    Track,
    CurveOnTrack,
    CurveData,
    DepthTrack as DepthTrackModel,
    PanelViewport,
    TrackHeaderTemplate,
    TrackType,
} from './models';
export type { ViewportState, RenderTrack } from './types';

// Layout / curve config
export type {
    CanvasLayoutTemplateId,
    CanvasLayoutTemplateDefinition,
    CurveSelector,
    TrackTemplateDefinition,
    PanelTemplateDefinition,
} from './layoutTemplates';
export { CANVAS_LAYOUT_TEMPLATES } from './layoutTemplates';

export type { CurvePresetId, CurvePreset } from './curvePresets';
export { CURVE_PRESETS } from './curvePresets';

// Viewport math utilities (consumed by canvas hooks)
export type { DepthTick } from './viewportUtils';
export {
    depthToPixel,
    pixelToDepth,
    calculateTickInterval,
    getVisibleTicks,
    valueToPixel,
    findNearestDepth,
    clampViewport,
    zoomViewport,
} from './viewportUtils';

// Scale-direction math shared with Canvas_1.0 (header limits + reversal)
export type { ScaleEdges } from './scaleMath';
export {
    resolveScaleRange,
    resolveScaleEdges,
    scaleValueToRatio,
    scaleRatioToValue,
    logTickRatios,
} from './scaleMath';

// UI components owned by this feature
export { default as PropertiesPanel } from './PropertiesPanel';
export { default as CanvasTabBar } from './CanvasTabBar';
export { default as Minimap } from './Minimap';
