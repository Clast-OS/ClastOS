import React from 'react';
import { Palette } from 'lucide-react';

export const ThemeSettings: React.FC = () => (
    <div className="bg-[#161B22] border border-[#30363D] rounded-lg p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
            <Palette className="w-4 h-4 text-[#3B82F6]" />
            <h3 className="text-sm font-medium text-[#c9d1d9]">Interface Theme</h3>
        </div>
        <div className="flex gap-3">
            <div className="flex-1 p-3 bg-[#0D1117] border border-[#3B82F6] rounded-md text-center text-xs text-[#F0F4F8]">
                Deep Sea (Default)
            </div>
            <div className="flex-1 p-3 bg-[#0D1117] border border-[#30363D] rounded-md text-center text-xs text-[#8B949E] cursor-not-allowed">
                High Contrast
            </div>
        </div>
    </div>
);
