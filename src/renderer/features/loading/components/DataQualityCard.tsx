import React, { useState } from 'react';
import {
    ChevronRight,
    AlertCircle,
    CheckCircle2
} from 'lucide-react';

interface DataQualityCardProps {
    groups: Record<string, any[]>;
    flaggedCurves: any[];
    primaryCurves: Record<string, string>;
    onPrimaryCurveChange: (cat: string, value: string) => void;
    wellMeta: any;
    nullSummary: any;
}

export const DataQualityCard: React.FC<DataQualityCardProps> = ({
    groups,
    flaggedCurves,
    primaryCurves,
    onPrimaryCurveChange,
    wellMeta,
    nullSummary,
}) => {
    const [expandedIssues, setExpandedIssues] = useState(false);

    return (
        <div className="flex-grow flex flex-col min-h-0 overflow-hidden px-8 py-6">
            <h5 className="flex-shrink-0 text-[11px] font-inter font-medium text-[#64748B] uppercase tracking-[0.08em] mb-6">Data Quality</h5>

            <div className="flex-grow overflow-y-auto custom-scrollbar pr-2">
                {flaggedCurves.length > 0 || Object.values(groups).some(g => g.length > 1) ? (
                    <div className="space-y-4">
                        {/* DECISION items (Multiple curves) */}
                        {Object.entries(groups).filter(([_, list]) => list.length > 1).map(([cat, list]) => (
                            <div key={cat} className="border-l-3 border-[#F59E0B] bg-[#1E1C1A]/30 pl-4 py-3 rounded-r">
                                <div className="flex items-start gap-3">
                                    <AlertCircle size={18} className="text-[#F59E0B] mt-0.5" />
                                    <div className="flex-1">
                                        <p className="text-[14px] font-inter font-medium text-[#F0F4F8]">Multiple {cat} curves</p>
                                        <p className="text-[12px] text-[#94A3B8] mb-3">
                                            {list.map(c => c.mnemonic_standard || c.mnemonic_original).join(' and ')} both measure {cat}.
                                        </p>
                                        <div className="flex items-center gap-3">
                                            <span className="text-[11px] text-[#64748B] font-inter uppercase">Primary</span>
                                            <select
                                                className="bg-[#0F1117] border border-[#2D3748] rounded px-3 py-1 text-[12px] text-[#F0F4F8] outline-none focus:border-[#3B82F6] transition-colors"
                                                value={primaryCurves[cat] || list[0].mnemonic_original}
                                                onChange={(e) => onPrimaryCurveChange(cat, e.target.value)}
                                            >
                                                {list.map(c => <option key={c.mnemonic_original} value={c.mnemonic_original}>{c.mnemonic_original}</option>)}
                                            </select>
                                            <span className="text-[11px] text-[#64748B] font-inter italic">
                                                {list.find(c => c.mnemonic_original !== (primaryCurves[cat] || list[0].mnemonic_original))?.mnemonic_original} loads as alternate
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}

                        {/* INFORMATION items (Suspect values) */}
                        {flaggedCurves.length > 0 && (
                            <div className={`border-l-3 border-[#4B5563] bg-[#161B22]/50 pl-4 py-3 rounded-r transition-all ${expandedIssues ? 'ring-1 ring-[#2D3748]' : ''}`}>
                                <div className="flex items-center justify-between cursor-pointer" onClick={() => setExpandedIssues(!expandedIssues)}>
                                    <div className="flex items-center gap-3">
                                        <div className="w-4 h-4 rounded-full border border-[#4B5563] flex items-center justify-center text-[10px] text-[#4B5563]">○</div>
                                        <span className="text-[14px] font-inter font-medium text-[#F0F4F8]">
                                            {flaggedCurves.length} curves have out-of-range values
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-1 text-[11px] text-[#3B82F6] font-medium">
                                        <span>{expandedIssues ? 'Collapse' : 'Review'}</span>
                                        <ChevronRight size={14} className={`transform transition-transform ${expandedIssues ? 'rotate-90' : ''}`} />
                                    </div>
                                </div>

                                {expandedIssues && (
                                    <div className="mt-4 space-y-3 pl-7">
                                        {flaggedCurves.map((c: any, i: number) => (
                                            <div key={i} className="flex items-center justify-between group/row">
                                                <div className="flex flex-col">
                                                    <span className="text-[13px] font-jetbrains font-medium text-white">{c.mnemonic_original}</span>
                                                    <span className="text-[11px] text-[#64748B] font-jetbrains">
                                                        {c.data.quality_flags.filter((f: any) => f > 0).length.toLocaleString()} pts out of range
                                                    </span>
                                                </div>
                                                <div className="flex gap-2">
                                                    <button className="h-7 px-3 bg-[#2D333B] hover:bg-[#444C56] border border-[#2D3748] rounded text-[11px] font-inter font-medium text-[#F0F4F8] transition-colors">Keep flagged ✓</button>
                                                    <button className="h-7 px-3 bg-[#1B2921] hover:bg-[#233A2C] border border-[#238636] rounded text-[11px] font-inter font-medium text-[#10B981] transition-colors">Mark missing</button>
                                                </div>
                                            </div>
                                        ))}
                                        <button className="w-full h-8 bg-[#2D3748] hover:bg-[#3B4252] text-[#F0F4F8] rounded text-[11px] font-inter font-semibold transition-colors mt-2">
                                            Accept all recommendations
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="flex items-center gap-3 text-[#10B981] bg-[#112111]/30 pl-4 py-4 rounded border-l-3 border-[#10B981]">
                        <CheckCircle2 size={18} />
                        <div className="flex flex-col">
                            <span className="text-[14px] font-inter font-medium">No issues found — data looks clean</span>
                            <span className="text-[12px] text-[#64748B]">Null: {wellMeta.NULL || '-9999.25'} · {nullSummary.declared_null_count?.toLocaleString()} values marked missing</span>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
