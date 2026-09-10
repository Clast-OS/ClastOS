const HEX_COLOR = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
const RGB_COLOR = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/i;
const GENERIC_CANVAS_COLOR = 0x6B7280;

const expandHex = (hex: string): string => (
    hex.length === 3 ? hex.split('').map((char) => char + char).join('') : hex
);

const cssVarValue = (color: string): string => {
    const match = color.match(/^var\((--[^),]+)(?:,[^)]+)?\)$/);
    if (!match || typeof document === 'undefined') return '';
    return getComputedStyle(document.documentElement).getPropertyValue(match[1]).trim();
};

export function resolvePixiColor(color: string | null | undefined, fallback = GENERIC_CANVAS_COLOR): number {
    const candidate = (color ?? '').trim();
    const resolved = candidate.startsWith('var(') ? cssVarValue(candidate) : candidate;
    const hexMatch = resolved.match(HEX_COLOR);
    if (hexMatch) return Number.parseInt(expandHex(hexMatch[1]), 16);
    const rgbMatch = resolved.match(RGB_COLOR);
    if (rgbMatch) {
        const [r, g, b] = rgbMatch.slice(1, 4).map((part) => Number.parseInt(part, 10));
        if ([r, g, b].every((part) => Number.isFinite(part) && part >= 0 && part <= 255)) {
            return (r << 16) + (g << 8) + b;
        }
    }
    return fallback;
}
