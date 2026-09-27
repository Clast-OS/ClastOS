import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as PIXI from 'pixi.js';

import type { MineralLine } from '../crossplot/types';
import { drawMineralLines } from './drawMineralLines';

// jsdom ships no 2d canvas: stub the context Pixi draws and measures with.
// A raw theme token in a label fill throws earlier, while Pixi parses the
// text style, so this stub never masks that failure.
const stubCanvasContext = () => {
    vi.spyOn(window.HTMLCanvasElement.prototype, 'getContext').mockImplementation(
        () =>
            ({
                font: '',
                fillStyle: '',
                strokeStyle: '',
                lineWidth: 1,
                textBaseline: 'alphabetic',
                globalAlpha: 1,
                measureText: () => ({ width: 10 }),
                fillText: () => undefined,
                strokeText: () => undefined,
                fillRect: () => undefined,
                clearRect: () => undefined,
                drawImage: () => undefined,
                putImageData: () => undefined,
                getImageData: () => ({ data: [] }),
                scale: () => undefined,
                translate: () => undefined,
                setTransform: () => undefined,
                save: () => undefined,
                restore: () => undefined,
            }) as unknown as CanvasRenderingContext2D,
    );
};

const line = (overrides: Partial<MineralLine> = {}): MineralLine => ({
    name: 'Limestone',
    label: 'Limestone',
    color: 'var(--color-text-secondary)',
    points: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
    ],
    ...overrides,
} as unknown as MineralLine);

const viewport = { xMin: 0, xMax: 2, yMin: 0, yMax: 2 };
const bounds = { x: 0, y: 0, width: 200, height: 200 };

describe('drawMineralLines', () => {
    beforeEach(() => {
        stubCanvasContext();
        document.documentElement.style.setProperty('--color-text-secondary', '#94A3B8');
    });

    it('renders labels with theme-token colors without handing var() to Pixi', () => {
        const g = new PIXI.Graphics();
        expect(() =>
            drawMineralLines(g, [line()], viewport, bounds, { xLog: false, yLog: false }),
        ).not.toThrow();
        const texts = g.children.filter((child) => child instanceof PIXI.Text);
        expect(texts.map((child) => (child as PIXI.Text).text)).toEqual(['Limestone']);
    });

    it('keeps hex line colors working', () => {
        const g = new PIXI.Graphics();
        expect(() =>
            drawMineralLines(
                g,
                [line({ color: '#F59E0B', label: 'Sand' })],
                viewport,
                bounds,
                { xLog: false, yLog: false },
            ),
        ).not.toThrow();
        expect(
            g.children.filter((child) => child instanceof PIXI.Text).length,
        ).toBe(1);
    });
});
