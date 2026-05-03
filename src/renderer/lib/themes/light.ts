import { DOMAIN_TOKENS, type ClastosTheme, type UiTokens } from './tokens';

const UI: UiTokens = {
  base: '#FFFFFF',
  surface: '#F8F9FA',
  elevated: '#FFFFFF',
  hover: '#F1F3F5',
  border: '#DEE2E6',
  borderLight: '#E9ECEF',
  textPrimary: '#1A1A2E',
  textSecondary: '#6B7280',
  textMuted: '#9CA3AF',
  textDisabled: '#D1D5DB',
  accent: '#3B82F6',
  accentHover: '#2563EB',
  accentMuted: 'rgba(59,130,246,0.08)',
  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',
  info: '#3B82F6',
  agent: '#8B5CF6',
  scrollbarTrack: '#F8F9FA',
  scrollbarThumb: '#D1D5DB',
  scrollbarThumbHover: '#9CA3AF',
};

export const theme: ClastosTheme = { ...UI, ...DOMAIN_TOKENS };
export const id = 'light';
export const name = 'Light';
export const description = 'Clean light theme';