import { isBrightColor } from './isBrightColor';

export const readableTextColor = (color: number): number => (isBrightColor(color) ? 0x0F172A : 0xE2E8F0);
