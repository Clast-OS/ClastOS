import React from 'react';
import type { DeleteConfirm } from '../types';

interface Props {
    deleteConfirm: DeleteConfirm | null;
    projectUnit: string;
    onConfirm: (confirm: DeleteConfirm) => void;
    onCancel: () => void;
}

const DeleteConfirmBox: React.FC<Props> = ({ deleteConfirm, projectUnit, onConfirm, onCancel }) => {
    if (!deleteConfirm) return null;
    const depthStr = deleteConfirm.type === 'top' && deleteConfirm.depth !== undefined
        ? ` at ${deleteConfirm.depth.toFixed(1)} ${projectUnit}`
        : deleteConfirm.type === 'zone' && deleteConfirm.topMd != null && deleteConfirm.baseMd != null
            ? ` from ${deleteConfirm.topMd.toFixed(1)} to ${deleteConfirm.baseMd.toFixed(1)} ${projectUnit}`
        : '';
    return (
        <div className="mx-2 my-1 p-3 bg-[#1C2128] border border-[#F8514940] rounded-md">
            <p className="text-[11px] text-[#C9D1D9] font-inter mb-2">
                Remove <span className="font-semibold text-white">{deleteConfirm.name}</span>{depthStr}?
            </p>
            <div className="flex gap-2">
                <button onClick={() => onConfirm(deleteConfirm)} className="px-3 py-1 bg-[#DA3633] text-white text-[11px] rounded">Remove</button>
                <button onClick={onCancel} className="px-3 py-1 bg-[#21262D] text-[#C9D1D9] text-[11px] rounded border border-[#30363D]">Cancel</button>
            </div>
        </div>
    );
};

export default DeleteConfirmBox;
