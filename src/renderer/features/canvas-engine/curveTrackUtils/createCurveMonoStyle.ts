import * as PIXI from 'pixi.js';

export const createCurveMonoStyle = (color: number) => new PIXI.TextStyle({
    fontFamily: 'JetBrains Mono',
    fontSize: 9,
    fill: color,
});
