import React from 'react';
import type { CurveOnTrack } from './models';

interface CurveIdentitySectionProps {
    curve: CurveOnTrack;
    datasetName?: string;
    pointCount?: number;
    depthFrom?: number;
    depthTo?: number;
}

const CurveIdentitySection: React.FC<CurveIdentitySectionProps> = ({
    curve,
    datasetName,
    pointCount,
    depthFrom,
    depthTo,
}) => (
    <section className="space-y-2">
        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Identity</div>
        <div className="font-jetbrains text-sm text-[#E5E7EB] space-y-2">
            <div className="flex flex-col gap-1">
                <span className="text-[#94A3B8] text-[11px] font-inter">Display Name</span>
                <span className="bg-[#161B22] border border-[#2D3748] rounded-[6px] px-2 py-1 w-full block">
                    {curve.displayName ?? curve.curveName}
                </span>
            </div>
            <div className="pt-1">Original Name: {curve.curveName}</div>
            <div>Source: {datasetName ?? curve.wellName}</div>
            <div>Unit: {curve.unit ?? '-'}</div>
            <div>Points: {pointCount ?? '-'}</div>
            <div>Depth: {depthFrom ?? '-'} - {depthTo ?? '-'}</div>
        </div>
    </section>
);

export default CurveIdentitySection;
