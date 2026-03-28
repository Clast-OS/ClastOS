// ── crossplot public API ────────────────────────────────────────────────────
// Import from this barrel, never from internal slice/component files directly.

// Store
export { useCrossplotStore } from './crossplotStore';
export type { CrossplotState } from './crossplotStore.types';

// All crossplot data types
export type {
    CrossplotAxisConfig,
    CrossplotColorBy,
    CrossplotColorRamp,
    CrossplotConfig,
    CrossplotDataset,
    CrossplotData,
    CrossplotPoint,
    CrossplotRange,
    CrossplotResolvedCurve,
    CrossplotWellMeta,
    DistributionStats,
    MineralLine,
    CrossplotFilter,
    CrossplotFilterCondition,
    CrossplotGroup,
    CrossplotSelectionTool,
    CrossplotTrendline,
    CanvasTheme,
} from './types';

// Template registry
export { getAll as getAllTemplates, getForAxes as getTemplateForAxes } from './templates';

// Themes (each file exports `theme`)
export { theme as darkTheme } from './themes/dark';
export { theme as northSeaTheme } from './themes/north_sea';
export { theme as deuteranopiaTheme } from './themes/deuteranopia';

// Root UI component (consumed by AnalysisView)
export { default as CrossplotArea } from './components/CrossplotArea';
