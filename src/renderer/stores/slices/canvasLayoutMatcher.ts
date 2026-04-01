import type { CurveSelector } from '../../features/canvas-engine/layoutTemplates';
import { GENERIC_CURVE_COLOR } from './canvasHelpers';
import type { CurveTemplateMetadata } from './canvasLayoutTypes';

const matchCurveSelector = (curve: CurveTemplateMetadata, selector: CurveSelector): boolean => {
    const mnemonic = curve.curve_name.trim().toUpperCase();
    const quantityType = (curve.quantity_type ?? '').trim().toLowerCase();
    const hasMnemonicMatch = selector.mnemonics?.some((m) => m.toUpperCase() === mnemonic) ?? false;
    const hasQuantityMatch = selector.quantityTypes?.some((q) => q.toLowerCase() === quantityType) ?? false;
    return hasMnemonicMatch || hasQuantityMatch;
};

export const pickCurveForSelector = (
    curves: CurveTemplateMetadata[],
    selector: CurveSelector,
    usedCurveIds: Set<string>,
): CurveTemplateMetadata | null => {
    const mnemonicMatches = curves.filter((c) =>
        !usedCurveIds.has(c.curve_id)
        && (selector.mnemonics?.some((m) => m.toUpperCase() === c.curve_name.trim().toUpperCase()) ?? false),
    );
    if (mnemonicMatches.length > 0) return mnemonicMatches[0];

    const quantityMatches = curves.filter((c) =>
        !usedCurveIds.has(c.curve_id)
        && (selector.quantityTypes?.some((q) => q.toLowerCase() === (c.quantity_type ?? '').trim().toLowerCase()) ?? false),
    );
    if (quantityMatches.length > 0) return quantityMatches[0];

    return curves.find((c) => !usedCurveIds.has(c.curve_id) && matchCurveSelector(c, selector)) ?? null;
};

export const pickTrackColor = (curve: CurveTemplateMetadata, existingColors: Set<string>): string => {
    const palette = curve.display_defaults?.palette ?? [];
    for (const color of palette) {
        if (!existingColors.has(color.toUpperCase())) return color;
    }
    return curve.display_defaults?.color_hex ?? GENERIC_CURVE_COLOR;
};
