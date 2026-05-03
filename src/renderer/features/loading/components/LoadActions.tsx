import React from 'react';

interface LoadActionsProps {
    canLoad: boolean;
    onLoad: () => void;
    onBack: () => void;
}

export const LoadActions: React.FC<LoadActionsProps> = ({ canLoad, onLoad, onBack }) => (
    <div className="flex items-center space-x-4 w-full">
        <button
            onClick={onLoad}
            disabled={!canLoad}
            className={`flex-1 bg-blue-600 hover:bg-blue-500 text-white font-semibold py-3 rounded-md shadow-lg transition-all ${!canLoad ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
            Load Now
        </button>
        <button
            onClick={onBack}
            className="px-8 bg-borderColor hover:bg-[#3D4859] text-gray-300 font-medium py-3 rounded-md transition-all"
        >
            Back
        </button>
    </div>
);
