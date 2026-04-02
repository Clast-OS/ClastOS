import * as PIXI from 'pixi.js';

export const createCurveLabelStyle = (color: number, fontSize?: number, fontWeight?: string, fontStyle?: string) => new PIXI.TextStyle({
    fontFamily: 'Inter',
    fontSize: fontSize ?? 11,
    fontWeight: (fontWeight ?? '600') as PIXI.TextStyleFontWeight,
    fontStyle: (fontStyle ?? 'normal') as PIXI.TextStyleFontStyle,
    fill: color,
});
