import React from 'react';

interface LoadSummaryCardProps {
    wellMeta: any;
    curveCount: number;
    pointCount: string;
    onLoad: () => void;
    onCancel: () => void;
}

export const LoadSummaryCard: React.FC<LoadSummaryCardProps> = ({
    wellMeta,
    curveCount,
    pointCount,
    onLoad,
    onCancel,
}) => (
    <div className="px-[20px] pt-[16px] pb-[20px] flex-shrink-0 bg-[#0F1117]">
        <span className="block text-[11px] font-inter font-medium text-[#64748B] uppercase tracking-[0.08em] mb-2">Ready to load</span>
        <h4 className="text-[16px] font-inter font-semibold text-[#F0F4F8] mb-1">
            {wellMeta.WELL || 'Unknown'}
        </h4>
        <p className="text-[12px] text-[#94A3B8] font-inter font-normal mb-[12px]">
            {curveCount} curves · {pointCount} points · {wellMeta.STRT?.toFixed(1) || '—'}–{wellMeta.STOP?.toFixed(1) || '—'} {wellMeta.STRT_UNIT || ''}
        </p>

        <div className="space-y-[6px]">
            <button
                onClick={onLoad}
                className="w-full h-[40px] bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-[6px] font-inter font-semibold text-[14px] transition-all"
            >
                Load Now
            </button>
            <button
                onClick={onCancel}
                className="w-full h-[36px] bg-transparent hover:bg-[#1A2030] border border-[#2D3748] text-[#94A3B8] hover:text-[#F0F4F8] rounded-[6px] font-inter font-normal text-[13px] transition-all"
            >
                Cancel
            </button>
        </div>
    </div>
);
