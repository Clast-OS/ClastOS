import React from 'react';

interface Props {
    wellMeta: Record<string, any>;
    fileName: string;
}

const WellMetaBlock: React.FC<Props> = ({ wellMeta, fileName }) => (
    <div className="px-[24px] pt-[20px] pb-[16px]">
        <div className="grid grid-cols-2 gap-x-8 gap-y-4">
            <div className="space-y-1">
                <span className="block text-[11px] text-[#64748B] font-inter font-normal">Well</span>
                <span className="block text-[16px] font-semibold text-[#F0F4F8] font-inter leading-tight">{wellMeta.WELL || 'Unknown'}</span>
            </div>
            <div className="space-y-1">
                <span className="block text-[11px] text-[#64748B] font-inter font-normal">Depth</span>
                <span className="block text-[13px] text-[#F0F4F8] font-inter font-normal">{`${wellMeta.STRT?.toFixed(1) || '—'} – ${wellMeta.STOP?.toFixed(1) || '—'} ${wellMeta.STRT_UNIT || ''}`}</span>
            </div>
            <div className="space-y-1">
                <span className="block text-[11px] text-[#64748B] font-inter font-normal">Sample rate</span>
                <span className="block text-[13px] text-[#F0F4F8] font-inter font-normal">{`${wellMeta.STEP?.toFixed(3) || '—'} ${wellMeta.STRT_UNIT || ''}`}</span>
            </div>
            <div className="space-y-1">
                <span className="block text-[11px] text-[#64748B] font-inter font-normal">File</span>
                <span className="block text-[12px] text-[#94A3B8] font-inter font-normal truncate max-w-[200px]" title={fileName}>{fileName}</span>
            </div>
            {wellMeta.UWI && (
                <div className="space-y-1">
                    <span className="block text-[11px] text-[#64748B] font-inter font-normal">UWI</span>
                    <span className="block text-[13px] text-[#F0F4F8] font-inter font-normal">{wellMeta.UWI}</span>
                </div>
            )}
        </div>
    </div>
);

export default WellMetaBlock;
