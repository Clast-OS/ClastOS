import React from 'react';

interface MetaRowProps {
    label: string;
    value: string;
    isMono?: boolean;
}

export const MetaRow: React.FC<MetaRowProps> = ({ label, value, isMono }) => (
    <div className="flex items-baseline gap-4">
        <span className="w-24 text-[12px] text-[#94A3B8]">{label}:</span>
        <span className={`text-[14px] text-[#F0F4F8] ${isMono ? 'font-jetbrains text-[13px]' : 'font-inter'}`}>{value}</span>
    </div>
);
