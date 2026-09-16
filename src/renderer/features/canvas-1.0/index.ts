export { Canvas1Plot } from './plotRegistration';
export type {
  Canvas1Config,
  Canvas1Selection,
  Canvas1SelectionSource,
  Canvas1Viewport,
  CanvasDocument,
  CurveData,
  CurveOnTrack,
  Panel,
  Track,
} from './types';
export { DEFAULT_CANVAS1_CONFIG, parseCanvas1Config } from './types';
export type {
  CanvasHit,
  CanvasHost,
  CanvasHostCapabilities,
  CursorDepthCallback,
  FormationTopView,
  ZoneSlotView,
} from './host';
export { PixiStaticHost } from './render/pixiStaticHost';
export { parseHexColor, pickDepthInterval, projectDepthToY, projectValueToX } from './render/scales';
export type { ScaleType } from './render/scales';
export { CANVAS1_CURVE_MAX_POINTS, fetchCurveData, listCanvases } from './api';
export type { CanvasDocumentRecord, CurveDataResponse } from './api';
export { useCanvas1Active, useCanvas1Status, useCanvas1Store } from './store/canvas1Store';
export type { Canvas1Status } from './store/canvas1Store';
export { resolveDefaultWell } from './wellResolve';
export type { ResolvedWell } from './wellResolve';
export { CURVE_PRESETS, getCurvePreset, getRecommendedPresetId } from './render/presets';
export type { CurvePreset } from './render/presets';
export {
  buildAutoLayoutCanvas,
  buildTemplateCanvas,
  catalogToCurve,
} from './render/builder';
export {
  getLayoutTemplate,
  LAYOUT_TEMPLATES,
  matchCurveSelector,
} from './render/templates';
export type {
  CatalogCurve,
  CurveSelector,
  LayoutTemplateDefinition,
  PanelTemplate,
  TrackTemplate,
} from './render/templates';
