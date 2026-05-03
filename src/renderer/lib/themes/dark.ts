import { DOMAIN_TOKENS, type ClastosTheme, type UiTokens } from './tokens';

const UI: UiTokens = {
  base: '#0F1117',
  surface: '#161B22',
  elevated: '#1E2530',
  hover: '#374151',
  border: '#2D3748',
  borderLight: '#374151',
  textPrimary: '#F0F4F8',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  textDisabled: '#4A5568',
  accent: '#3B82F6',
  accentHover: '#2563EB',
  accentMuted: 'rgba(59,130,246,0.1)',
  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',
  info: '#3B82F6',
  agent: '#8B5CF6',
  scrollbarTrack: '#0F1117',
  scrollbarThumb: '#334155',
  scrollbarThumbHover: '#475569',
};

export const theme: ClastosTheme = { ...UI, ...DOMAIN_TOKENS };
export const id = 'dark';
export const name = 'Dark';
export const description = 'Default dark theme (ProductBible)';