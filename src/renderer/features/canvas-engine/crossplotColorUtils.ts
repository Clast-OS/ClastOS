let cssVarCache: Record<string, string> | null = null;
let cachedThemeId: string | null = null;

export function resolveCSSVar(value: string): string {
  if (!value.startsWith('var(--')) return value;
  const name = value.slice(4, -1);
  const themeId = document.documentElement.getAttribute('data-theme');
  if (cssVarCache && cachedThemeId === themeId && cssVarCache[name]) {
    return cssVarCache[name];
  }
  const resolved = getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#000000';
  if (!cssVarCache || cachedThemeId !== themeId) {
    cssVarCache = { [name]: resolved };
    cachedThemeId = themeId;
  } else {
    cssVarCache[name] = resolved;
  }
  return resolved;
}

export function colorToHexNumber(color: string): number {
  return parseInt(resolveCSSVar(color).replace('#', ''), 16);
}

export function hexToTint(hex: string): number {
  return colorToHexNumber(hex);
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const value = resolveCSSVar(hex).replace('#', '');
  return {
    r: parseInt(value.substring(0, 2), 16),
    g: parseInt(value.substring(2, 4), 16),
    b: parseInt(value.substring(4, 6), 16),
  };
}

export function interpolateColor(start: string, end: string, t: number): string {
  const s = hexToRgb(start);
  const e = hexToRgb(end);
  const r = Math.round(s.r + (e.r - s.r) * t);
  const g = Math.round(s.g + (e.g - s.g) * t);
  const b = Math.round(s.b + (e.b - s.b) * t);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}