import { describe, expect, it } from 'vitest';
import { resolvePixiColor } from './resolvePixiColor';

describe('resolvePixiColor', () => {
    it('converts hex colors to Pixi numeric colors', () => {
        expect(resolvePixiColor('#10B981')).toBe(0x10B981);
        expect(resolvePixiColor('#abc')).toBe(0xAABBCC);
    });

    it('resolves CSS variables before conversion', () => {
        document.documentElement.style.setProperty('--color-text-disabled', '#94A3B8');
        expect(resolvePixiColor('var(--color-text-disabled)')).toBe(0x94A3B8);
    });

    it('falls back to the generic canvas color for invalid persisted colors', () => {
        expect(resolvePixiColor('')).toBe(0x6B7280);
        expect(resolvePixiColor('not-a-color')).toBe(0x6B7280);
    });
});
