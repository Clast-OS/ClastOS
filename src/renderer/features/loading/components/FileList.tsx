import React from 'react';
import { Check } from 'lucide-react';
import type { FileLoadStatus } from '../store/loadingStore';

interface FileListProps {
    files: FileLoadStatus[];
}

export const FileList: React.FC<FileListProps> = ({ files }) => (
    <ul className="space-y-3">
        {files.map((file, i) => (
            <li key={i} className="flex items-start space-x-3">
                <div className="bg-green-500/10 p-1 rounded-full">
                    <Check size={14} className="text-green-500" />
                </div>
                <div>
                    <p className="text-sm text-white font-medium">
                        Well: {file.analysis?.parser_result.well_metadata.WELL || file.name}
                    </p>
                    <p className="text-xs text-gray-500">
                        {file.analysis?.parser_result.curves.length} curves, {file.analysis?.parser_result.curves[0]?.data.values.length} data points
                    </p>
                </div>
            </li>
        ))}
    </ul>
);
