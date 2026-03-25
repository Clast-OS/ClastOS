import React from 'react';
import { useLoadingStore } from '../../stores/loadingStore';
import { Loader2, FileCode } from 'lucide-react';

export const ReceivedState: React.FC = () => {
    const files = useLoadingStore((s) => s.files);

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {files.map((file) => (
                <div key={file.id} className="bg-[#1E2530] p-4 rounded-md border border-[#30363D] flex items-center space-x-4">
                    <div className="bg-[#2D3748] p-2 rounded-md">
                        <FileCode size={24} className="text-blue-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-white truncate">{file.name}</p>
                        <p className="text-xs text-gray-400">{(file.size / 1024).toFixed(1)} KB</p>
                    </div>
                    <div className="flex items-center space-x-2">
                        <span className="text-xs text-blue-400 font-medium">Reading...</span>
                        <Loader2 size={16} className="animate-spin text-blue-400" />
                    </div>
                </div>
            ))}
        </div>
    );
};
