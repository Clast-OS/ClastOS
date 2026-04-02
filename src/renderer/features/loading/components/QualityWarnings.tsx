import React, { useState } from 'react';
import type { LasCurve } from '../types';
import { ChevronRight, AlertCircle } from 'lucide-react';

interface QualityWarningsProps {
    groups: Record<string, LasCurve[]>;
    flaggedCurves: LasCurve[];
    primaryCurves: Record<string, string>;
    onPrimaryChange: (cat: string, value: string) => void;
}

export const QualityWarnings: React.FC<QualityWarningsProps> = ({
    groups, flaggedCurves, primaryCurves, onPrimaryChange
}) => {
    const [expandedIssues, setExpandedIssues] = useState(false);
    return (
        <div className="space-y-4">
            {Object.entries(groups).filter(([_, list]) => list.length > 1).map(([cat, list]) => (
                <div key={cat} className="border-l-3 border-[#F59E0B] bg-[#1E1C1A]/30 pl-4 py-3 rounded-r">
                    <div className="flex items-start gap-3 text-left">
                        <AlertCircle size={18} className="text-[#F59E0B] mt-0.5" />
                        <div className="flex-1">
                            <p className="text-[14px] font-inter font-medium text-[#F0F4F8]">Multiple {cat} curves</p>
                            <p className="text-[12px] text-[#94A3B8] mb-3">{list.map((c) => c.mnemonic_standard || c.mnemonic_original).join(' and ')} measure {cat}.</p>
                            <div className="flex items-center gap-3">
                                <span className="text-[11px] text-[#64748B] font-inter uppercase">Primary</span>
                                <select className="bg-[#0F1117] border border-[#2D3748] rounded px-3 py-1 text-[12px] text-[#F0F4F8] outline-none" value={primaryCurves[cat] || list[0].mnemonic_original} onChange={(e) => onPrimaryChange(cat, e.target.value)}>
                                    {list.map((c) => <option key={c.mnemonic_original} value={c.mnemonic_original}>{c.mnemonic_original}</option>)}
                                </select>
                            </div>
                        </div>
                    </div>
                </div>
            ))}
            {flaggedCurves.length > 0 && (
                <div className={`border-l-3 border-[#4B5563] bg-[#161B22]/50 pl-4 py-3 rounded-r transition-all ${expandedIssues ? 'ring-1 ring-[#2D3748]' : ''}`}>
                    <div className="flex items-center justify-between cursor-pointer" onClick={() => setExpandedIssues(!expandedIssues)}>
                        <div className="flex items-center gap-3">
                            <div className="w-4 h-4 rounded-full border border-[#4B5563] flex items-center justify-center text-[10px] text-[#4B5563]">○</div>
                            <span className="text-[14px] font-inter font-medium text-[#F0F4F8]">{flaggedCurves.length} curves have out-of-range values</span>
                        </div>
                        <div className="flex items-center gap-1 text-[11px] text-[#3B82F6] font-medium">
                            <span>{expandedIssues ? 'Collapse' : 'Review'}</span>
                            <ChevronRight size={14} className={`transform transition-transform ${expandedIssues ? 'rotate-90' : ''}`} />
                        </div>
                    </div>
                    {expandedIssues && (
                        <div className="mt-4 space-y-3 pl-7 text-left">
                            {flaggedCurves.map((c: LasCurve, i: number) => (
                                <div key={i} className="flex items-center justify-between group/row">
                                    <div className="flex flex-col">
                                        <span className="text-[13px] font-jetbrains font-medium text-white">{c.mnemonic_original}</span>
                                        <span className="text-[11px] text-[#64748B] font-jetbrains">{c.data.quality_flags.filter((f: number) => f > 0).length.toLocaleString()} pts out of range</span>
                                    </div>
                                    <div className="flex gap-2">
                                        <button className="h-7 px-3 bg-[#2D333B] border border-[#2D3748] rounded text-[11px] text-[#F0F4F8]">Keep flagged ✓</button>
                                        <button className="h-7 px-3 bg-[#1B2921] border border-[#238636] rounded text-[11px] text-[#10B981]">Mark missing</button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};
