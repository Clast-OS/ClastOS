import React from 'react';

interface TextPropertiesFieldsProps {
    fontSize: number;
    fontWeight: string | undefined;
    fontStyle: string | undefined;
    onFontSizeChange: (size: number) => void;
    onFontWeightChange: (weight: 'normal' | 'bold') => void;
    onFontStyleChange: (style: 'normal' | 'italic') => void;
}

export const TextPropertiesFields: React.FC<TextPropertiesFieldsProps> = ({
    fontSize,
    fontWeight,
    fontStyle,
    onFontSizeChange,
    onFontWeightChange,
    onFontStyleChange,
}) => (
    <section className="space-y-3">
        <div className="text-xs tracking-[0.16em] uppercase text-text-muted font-inter">Text Properties</div>
        <div className="space-y-3 font-jetbrains text-sm text-text-primary">
            <div className="flex items-center gap-2">
                <span className="text-[11px] text-text-secondary font-inter w-14">Size</span>
                <select
                    value={fontSize}
                    onChange={(event) => onFontSizeChange(Number.parseInt(event.target.value, 10))}
                    className="flex-1 bg-surface border border-borderColor rounded-[6px] px-2 py-1"
                >
                    <option value={9}>9</option>
                    <option value={10}>10</option>
                    <option value={11}>11</option>
                    <option value={12}>12</option>
                    <option value={13}>13</option>
                    <option value={14}>14</option>
                </select>
            </div>
            <div className="flex items-center gap-2">
                <span className="text-[11px] text-text-secondary font-inter w-14">Weight</span>
                <div className="flex gap-1">
                    <button type="button" onClick={() => onFontWeightChange('normal')} className={`px-3 py-1 rounded-[6px] border text-xs ${fontWeight !== 'bold' ? 'border-accentColor text-white' : 'border-borderColor text-text-secondary'}`}>Normal</button>
                    <button type="button" onClick={() => onFontWeightChange('bold')} className={`px-3 py-1 rounded-[6px] border text-xs ${fontWeight === 'bold' ? 'border-accentColor text-white' : 'border-borderColor text-text-secondary'}`}>Bold</button>
                </div>
            </div>
            <div className="flex items-center gap-2">
                <span className="text-[11px] text-text-secondary font-inter w-14">Style</span>
                <div className="flex gap-1">
                    <button type="button" onClick={() => onFontStyleChange('normal')} className={`px-3 py-1 rounded-[6px] border text-xs ${fontStyle !== 'italic' ? 'border-accentColor text-white' : 'border-borderColor text-text-secondary'}`}>Normal</button>
                    <button type="button" onClick={() => onFontStyleChange('italic')} className={`px-3 py-1 rounded-[6px] border text-xs ${fontStyle === 'italic' ? 'border-accentColor text-white' : 'border-borderColor text-text-secondary'}`}>Italic</button>
                </div>
            </div>
        </div>
    </section>
);
