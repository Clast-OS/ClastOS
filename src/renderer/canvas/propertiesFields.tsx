import React from 'react';
import { ArrowLeftToLine } from 'lucide-react';

export const PRESET_COLORS = ['#10B981', '#F59E0B', '#3B82F6', '#EF4444', '#F97316', '#EAB308', '#8B5CF6', '#94A3B8'];

/* ---------- Color Picker ---------- */

interface ColorPickerFieldProps {
    value: string;
    onChange: (color: string) => void;
    keyPrefix?: string;
    inputClassName?: string;
}

export const ColorPickerField: React.FC<ColorPickerFieldProps> = ({ value, onChange, keyPrefix = '', inputClassName }) => (
    <>
        <div className="flex items-center gap-2">
            <input
                type="color"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className="w-8 h-8 rounded-[6px] border border-[#2D3748] bg-transparent cursor-pointer p-0"
            />
            <input
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className={`flex-1 bg-[#161B22] border border-[#2D3748] rounded-[6px] px-3 py-2 ${inputClassName ?? ''}`}
            />
        </div>
        <div className="flex flex-wrap gap-2">
            {PRESET_COLORS.map((color) => (
                <button
                    key={`${keyPrefix}${color}`}
                    type="button"
                    onClick={() => onChange(color)}
                    className="w-6 h-6 rounded-[6px] border border-[#2D3748]"
                    style={{ backgroundColor: color }}
                />
            ))}
        </div>
    </>
);

/* ---------- Text Properties ---------- */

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
        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Text Properties</div>
        <div className="space-y-3 font-jetbrains text-sm text-[#E5E7EB]">
            <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#94A3B8] font-inter w-14">Size</span>
                <select
                    value={fontSize}
                    onChange={(event) => onFontSizeChange(Number.parseInt(event.target.value, 10))}
                    className="flex-1 bg-[#161B22] border border-[#2D3748] rounded-[6px] px-2 py-1"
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
                <span className="text-[11px] text-[#94A3B8] font-inter w-14">Weight</span>
                <div className="flex gap-1">
                    <button type="button" onClick={() => onFontWeightChange('normal')} className={`px-3 py-1 rounded-[6px] border text-xs ${fontWeight !== 'bold' ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8]'}`}>Normal</button>
                    <button type="button" onClick={() => onFontWeightChange('bold')} className={`px-3 py-1 rounded-[6px] border text-xs ${fontWeight === 'bold' ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8]'}`}>Bold</button>
                </div>
            </div>
            <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#94A3B8] font-inter w-14">Style</span>
                <div className="flex gap-1">
                    <button type="button" onClick={() => onFontStyleChange('normal')} className={`px-3 py-1 rounded-[6px] border text-xs ${fontStyle !== 'italic' ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8]'}`}>Normal</button>
                    <button type="button" onClick={() => onFontStyleChange('italic')} className={`px-3 py-1 rounded-[6px] border text-xs ${fontStyle === 'italic' ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8]'}`}>Italic</button>
                </div>
            </div>
        </div>
    </section>
);

/* ---------- Render Order ---------- */

interface RenderOrderButtonsProps {
    curveIndex?: number;
    totalCurves?: number;
    onReorderCurve?: (direction: -1 | 1) => void;
}

export const RenderOrderButtons: React.FC<RenderOrderButtonsProps> = ({ curveIndex, totalCurves, onReorderCurve }) => (
    <section className="space-y-2">
        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Render Order</div>
        <div className="grid grid-cols-2 gap-2">
            <button
                type="button"
                disabled={curveIndex === 0}
                onClick={() => onReorderCurve?.(-1)}
                className="px-3 py-2 rounded-[6px] border border-[#2D3748] text-[#94A3B8] hover:text-white disabled:opacity-30 font-inter text-xs flex items-center justify-center gap-2"
            >
                <ArrowLeftToLine size={14} className="rotate-90" />
                Up
            </button>
            <button
                type="button"
                disabled={curveIndex === (totalCurves ?? 1) - 1}
                onClick={() => onReorderCurve?.(1)}
                className="px-3 py-2 rounded-[6px] border border-[#2D3748] text-[#94A3B8] hover:text-white disabled:opacity-30 font-inter text-xs flex items-center justify-center gap-2"
            >
                <ArrowLeftToLine size={14} className="-rotate-90" />
                Down
            </button>
        </div>
    </section>
);
