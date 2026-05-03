import React from 'react';
import { CheckCircle2 } from 'lucide-react';

interface QualityMetricsProps {
    wellNull: string;
    nullCount: number;
}

export const QualityMetrics: React.FC<QualityMetricsProps> = ({ wellNull, nullCount }) => (
    <div className="flex items-center gap-3 text-success bg-[#112111]/30 pl-4 py-4 rounded border-l-3 border-success">
        <CheckCircle2 size={18} />
        <div className="flex flex-col">
            <span className="text-[14px] font-inter font-medium">No issues found — data looks clean</span>
            <span className="text-[12px] text-text-muted">
                Null: {wellNull || '-9999.25'} · {nullCount.toLocaleString()} values marked missing
            </span>
        </div>
    </div>
);
