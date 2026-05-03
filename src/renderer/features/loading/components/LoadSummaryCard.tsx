import React from 'react';
import type { FileLoadStatus } from '../store/loadingStore';
import { FileList } from './FileList';

interface LoadSummaryCardProps {
    files: FileLoadStatus[];
}

export const LoadSummaryCard: React.FC<LoadSummaryCardProps> = ({ files }) => (
    <div className="bg-elevated w-full p-6 rounded-md border border-borderColor text-left space-y-4">
        <p className="text-sm text-gray-300">
            Will be added to <span className="font-bold text-white tracking-widest uppercase">PROJECT HOME</span>:
        </p>
        <FileList files={files} />
        <div className="pt-4 border-t border-borderColor text-xs text-gray-500">
            <p>Original files are preserved in the immutable vault.</p>
        </div>
    </div>
);
