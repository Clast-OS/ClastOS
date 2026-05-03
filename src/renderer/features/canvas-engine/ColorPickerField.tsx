import React from 'react';
import { PRESET_COLORS } from './propertiesPresetColors';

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
                className="w-8 h-8 rounded-[6px] border border-borderColor bg-transparent cursor-pointer p-0"
            />
            <input
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className={`flex-1 bg-surface border border-borderColor rounded-[6px] px-3 py-2 ${inputClassName ?? ''}`}
            />
        </div>
        <div className="flex flex-wrap gap-2">
            {PRESET_COLORS.map((color) => (
                <button
                    key={`${keyPrefix}${color}`}
                    type="button"
                    onClick={() => onChange(color)}
                    className="w-6 h-6 rounded-[6px] border border-borderColor"
                    style={{ backgroundColor: color }}
                />
            ))}
        </div>
    </>
);
