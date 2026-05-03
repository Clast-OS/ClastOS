import React from 'react';
import { Palette } from 'lucide-react';

export const ThemeSettings: React.FC = () => (
    <div className="bg-surface border border-borderColor rounded-lg p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
            <Palette className="w-4 h-4 text-accentColor" />
            <h3 className="text-sm font-medium text-[#c9d1d9]">Interface Theme</h3>
        </div>
        <div className="flex gap-3">
            <div className="flex-1 p-3 bg-base border border-accentColor rounded-md text-center text-xs text-text-primary">
                Deep Sea (Default)
            </div>
            <div className="flex-1 p-3 bg-base border border-borderColor rounded-md text-center text-xs text-[#8B949E] cursor-not-allowed">
                High Contrast
            </div>
        </div>
    </div>
);
