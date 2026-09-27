import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as PIXI from 'pixi.js';

import type { FormationTop } from '../../lib/formationTopsApi';
import { renderFormationTops } from './FormationTopsRenderer';

// jsdom ships no 2d canvas: stub the context Pixi measures text with. The
// reported crash throws earlier, while Pixi parses the text style, so this
// stub never masks it.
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

const top = (overrides: Partial<FormationTop> = {}): FormationTop => ({
    top_id: 'top-1',
    formation_name: 'Brent',
    top_depth_md: 150,
    base_depth_md: null,
    group_name: null,
    lithology: null,
    confidence: 'high',
    method: null,
    notes: null,
    interpretation_date: '2026-01-01',
    ...overrides,
});

describe('renderFormationTops', () => {
    beforeEach(() => {
        stubCanvasContext();
        document.documentElement.style.setProperty('--color-text-secondary', '#94A3B8');
    });

    it('renders name and depth labels without handing raw CSS vars to Pixi', () => {
        const graphics = new PIXI.Graphics();
        const labels = new PIXI.Container();
        expect(() =>
            renderFormationTops(graphics, labels, [top()], [], {
                depthFrom: 100,
                depthTo: 200,
                pixelsPerUnit: 2,
            }),
        ).not.toThrow();
        const texts = labels.children.filter((child) => child instanceof PIXI.Text);
        expect(texts.map((child) => (child as PIXI.Text).text)).toEqual(['Brent', '150.0m']);
    });

    it('skips tops outside the viewport', () => {
        const graphics = new PIXI.Graphics();
        const labels = new PIXI.Container();
        renderFormationTops(graphics, labels, [top({ top_depth_md: 500 })], [], {
            depthFrom: 100,
            depthTo: 200,
            pixelsPerUnit: 2,
        });
        expect(labels.children.length).toBe(0);
    });
});
