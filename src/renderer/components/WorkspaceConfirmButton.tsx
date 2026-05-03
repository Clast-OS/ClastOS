import React from 'react';

interface WorkspaceConfirmButtonProps {
    onClick: () => void;
}

export const WorkspaceConfirmButton: React.FC<WorkspaceConfirmButtonProps> = ({ onClick }) => (
    <div className="px-6 py-4 bg-base flex justify-end">
        <button
            onClick={onClick}
            className="px-6 py-2 bg-accentColor hover:bg-accent-hover text-white rounded-lg text-sm font-semibold transition-all shadow-lg shadow-blue-500/10"
        >
            Set Workspace
        </button>
    </div>
);
