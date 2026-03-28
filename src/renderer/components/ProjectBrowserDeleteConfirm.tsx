import React from 'react';

interface ProjectBrowserDeleteConfirmProps {
  deleteConfirm: {
    type: 'well' | 'dataset' | 'curve' | 'canvas' | 'top';
    name: string;
    id: string;
    nodeId: string;
    depth?: number;
  } | null;
  projectUnit: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ProjectBrowserDeleteConfirm: React.FC<ProjectBrowserDeleteConfirmProps> = ({
  deleteConfirm,
  projectUnit,
  onConfirm,
  onCancel,
}) => {
  if (!deleteConfirm) return null;

  const isTop = deleteConfirm.type === 'top';
  const depthStr =
    isTop && deleteConfirm.depth !== undefined
      ? ` at ${deleteConfirm.depth.toFixed(1)} ${projectUnit}`
      : '';

  return (
    <div className="mx-2 my-1 p-3 bg-[#1C2128] border border-[#F8514940] rounded-md">
      <p className="text-[11px] text-[#C9D1D9] font-inter mb-2">
        Remove <span className="font-semibold text-white">{deleteConfirm.name}</span>
        {depthStr}?
      </p>
      <div className="flex gap-2">
        <button
          onClick={onConfirm}
          className="px-3 py-1 bg-[#DA3633] text-white text-[11px] rounded"
        >
          Remove
        </button>
        <button
          onClick={onCancel}
          className="px-3 py-1 bg-[#21262D] text-[#C9D1D9] text-[11px] rounded border border-[#30363D]"
        >
          Cancel
        </button>
      </div>
    </div>
  );
};
