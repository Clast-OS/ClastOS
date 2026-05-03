import type { ClastosTheme } from './tokens';

function hexToPixi(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

export function themeToPixiPalette(theme: ClastosTheme) {
  return {
    background: hexToPixi(theme.base),
    surface: hexToPixi(theme.surface),
    elevated: hexToPixi(theme.elevated),
    border: hexToPixi(theme.border),
    axis: hexToPixi(theme.borderLight),
    tickLabel: hexToPixi(theme.textSecondary),
    title: hexToPixi(theme.textPrimary),
    accent: hexToPixi(theme.accent),
    agent: hexToPixi(theme.agent),
    gridLines: hexToPixi(theme.borderLight),
    selection: hexToPixi(theme.accent),
    gammaRay: hexToPixi(theme.gr),
    bulkDensity: hexToPixi(theme.rhob),
    neutronPorosity: hexToPixi(theme.nphi),
    deepResistivity: hexToPixi(theme.resistivityDeep),
    mediumResistivity: hexToPixi(theme.resistivityMedium),
    shallowResistivity: hexToPixi(theme.resistivityShallow),
    sonic: hexToPixi(theme.dt),
    caliper: hexToPixi(theme.cali),
    sandstone: hexToPixi(theme.sandstone),
    limestone: hexToPixi(theme.limestone),
    dolomite: hexToPixi(theme.dolomite),
  };
}