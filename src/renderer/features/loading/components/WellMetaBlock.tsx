import React from 'react';

interface Props {
    wellMeta: Record<string, any>;
    fileName: string;
}

const WellMetaBlock: React.FC<Props> = ({ wellMeta, fileName }) => (
    <div className="px-[24px] pt-[20px] pb-[16px]">
        <div className="grid grid-cols-2 gap-x-8 gap-y-4">
            <div className="space-y-1">
                <span className="block text-[11px] text-text-muted font-inter font-normal">Well</span>
                <span className="block text-[16px] font-semibold text-text-primary font-inter leading-tight">{wellMeta.WELL || 'Unknown'}</span>
            </div>
            <div className="space-y-1">
                <span className="block text-[11px] text-text-muted font-inter font-normal">Depth</span>
                <span className="block text-[13px] text-text-primary font-inter font-normal">{`${wellMeta.STRT?.toFixed(1) || '—'} – ${wellMeta.STOP?.toFixed(1) || '—'} ${wellMeta.STRT_UNIT || ''}`}</span>
            </div>
            <div className="space-y-1">
                <span className="block text-[11px] text-text-muted font-inter font-normal">Sample rate</span>
                <span className="block text-[13px] text-text-primary font-inter font-normal">{`${wellMeta.STEP?.toFixed(3) || '—'} ${wellMeta.STRT_UNIT || ''}`}</span>
            </div>
            <div className="space-y-1">
                <span className="block text-[11px] text-text-muted font-inter font-normal">File</span>
                <span className="block text-[12px] text-text-secondary font-inter font-normal truncate max-w-[200px]" title={fileName}>{fileName}</span>
            </div>
            {wellMeta.UWI && (
                <div className="space-y-1">
                    <span className="block text-[11px] text-text-muted font-inter font-normal">UWI</span>
                    <span className="block text-[13px] text-text-primary font-inter font-normal">{wellMeta.UWI}</span>
                </div>
            )}
        </div>
    </div>
);

export default WellMetaBlock;
