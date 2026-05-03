import React from 'react';
import { Terminal } from 'lucide-react';

export const DevSettings: React.FC = () => (
    <div className="bg-surface border border-borderColor rounded-lg p-6 shadow-sm opacity-50">
        <div className="flex items-center gap-3 mb-4">
            <Terminal className="w-4 h-4 text-accentColor" />
            <h3 className="text-sm font-medium text-[#c9d1d9]">Developer Tools</h3>
        </div>
        <p className="text-xs text-[#8B949E]">Developer settings are managed via the system config file.</p>
    </div>
);
