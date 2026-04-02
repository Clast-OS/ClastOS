import React from 'react';

interface WorkspaceConfirmButtonProps {
    onClick: () => void;
}

export const WorkspaceConfirmButton: React.FC<WorkspaceConfirmButtonProps> = ({ onClick }) => (
    <div className="px-6 py-4 bg-[#0D1117] flex justify-end">
        <button
            onClick={onClick}
            className="px-6 py-2 bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-lg text-sm font-semibold transition-all shadow-lg shadow-blue-500/10"
        >
            Set Workspace
        </button>
    </div>
);
