import { DOMAIN_TOKENS, type ClastosTheme, type UiTokens } from './tokens';

const UI: UiTokens = {
  base: '#F5F0E8',
  surface: '#FAF6EF',
  elevated: '#FFFDF5',
  hover: '#F0EAE0',
  border: '#E2DCD0',
  borderLight: '#EBE5D9',
  textPrimary: '#3D3229',
  textSecondary: '#8B7D6B',
  textMuted: '#A99B8A',
  textDisabled: '#C4B8A8',
  accent: '#C9774D',
  accentHover: '#B8683E',
  accentMuted: 'rgba(201,119,77,0.1)',
  success: '#6B8F71',
  warning: '#D4A050',
  error: '#C25A4A',
  info: '#5B8FA8',
  agent: '#8B5CF6',
  scrollbarTrack: '#F5F0E8',
  scrollbarThumb: '#D4C9BA',
  scrollbarThumbHover: '#B8AB99',
};

export const theme: ClastosTheme = { ...UI, ...DOMAIN_TOKENS };
export const id = 'warm';
export const name = 'Warm';
export const description = 'Warm sepia-toned theme';