export interface UiTokens {
  base: string;
  surface: string;
  elevated: string;
  hover: string;
  border: string;
  borderLight: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textDisabled: string;
  accent: string;
  accentHover: string;
  accentMuted: string;
  success: string;
  warning: string;
  error: string;
  info: string;
  agent: string;
  scrollbarTrack: string;
  scrollbarThumb: string;
  scrollbarThumbHover: string;
}

export interface DomainTokens {
  gr: string; rt: string; rhob: string; nphi: string;
  dt: string; cali: string; sp: string; pe: string;
  resistivityDeep: string; resistivityMedium: string; resistivityShallow: string;
  sandstone: string; shale: string; limestone: string;
  dolomite: string; coal: string; anhydrite: string; salt: string; basement: string;
  qualitySuspect: string; qualityBad: string; qualityMissing: string; qualityInterpolated: string;
  gammaRay: string[]; density: string[]; neutron: string[];
  resistivity: string[]; sonic: string[];
  nodeSource: string; nodeQc: string; nodePetrophysics: string;
  nodeMl: string; nodeVisualization: string; nodeOutput: string; nodeUser: string;
}

export type ClastosTheme = UiTokens & DomainTokens;

const UI_TOKEN_KEYS: Record<keyof UiTokens, string> = {
  base: '--color-base', surface: '--color-surface', elevated: '--color-elevated',
  hover: '--color-hover', border: '--color-border', borderLight: '--color-border-light',
  textPrimary: '--color-text-primary', textSecondary: '--color-text-secondary',
  textMuted: '--color-text-muted', textDisabled: '--color-text-disabled',
  accent: '--color-accent', accentHover: '--color-accent-hover',
  accentMuted: '--color-accent-muted', success: '--color-success', warning: '--color-warning',
  error: '--color-error', info: '--color-info', agent: '--color-agent',
  scrollbarTrack: '--color-scrollbar-track', scrollbarThumb: '--color-scrollbar-thumb',
  scrollbarThumbHover: '--color-scrollbar-thumb-hover',
};

export function uiTokensToCssVars(ui: UiTokens): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const key in UI_TOKEN_KEYS) {
    const k = key as keyof UiTokens;
    vars[UI_TOKEN_KEYS[k]] = ui[k];
  }
  return vars;
}

export const DOMAIN_TOKENS: DomainTokens = {
  gr: '#22C55E', rt: '#F59E0B', rhob: '#EF4444', nphi: '#3B82F6',
  dt: '#A855F7', cali: '#6B7280', sp: '#EC4899', pe: '#14B8A6',
  resistivityDeep: '#EF4444', resistivityMedium: '#F97316', resistivityShallow: '#EAB308',
  sandstone: '#F59E0B', shale: '#6B7280', limestone: '#3B82F6',
  dolomite: '#8B5CF6', coal: '#111827', anhydrite: '#F9A8D4', salt: '#F0F4F8', basement: '#7C3AED',
  qualitySuspect: '#F59E0B', qualityBad: '#EF4444', qualityMissing: '#94A3B8', qualityInterpolated: '#8B5CF6',
  gammaRay: ['#10B981', '#34D399', '#6EE7B7', '#A7F3D0', '#D1FAE5'],
  density: ['#F59E0B', '#FBBF24', '#FCD34D'],
  neutron: ['#3B82F6', '#60A5FA', '#93C5FD'],
  resistivity: ['#EF4444', '#F97316', '#EAB308', '#84CC16', '#22C55E'],
  sonic: ['#8B5CF6', '#A78BFA', '#C4B5FD'],
  nodeSource: '#1A1130', nodeQc: '#1A0A0A', nodePetrophysics: '#1B2921',
  nodeMl: '#2D1B4E', nodeVisualization: '#0A0E17', nodeOutput: '#1E1C1A', nodeUser: '#1E1C1A',
};