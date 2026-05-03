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
                <div key={cat} className="border-l-3 border-warning bg-surface/30 pl-4 py-3 rounded-r">
                    <div className="flex items-start gap-3 text-left">
                        <AlertCircle size={18} className="text-warning mt-0.5" />
                        <div className="flex-1">
                            <p className="text-[14px] font-inter font-medium text-text-primary">Multiple {cat} curves</p>
                            <p className="text-[12px] text-text-secondary mb-3">{list.map((c) => c.mnemonic_standard || c.mnemonic_original).join(' and ')} measure {cat}.</p>
                            <div className="flex items-center gap-3">
                                <span className="text-[11px] text-text-muted font-inter uppercase">Primary</span>
                                <select className="bg-base border border-borderColor rounded px-3 py-1 text-[12px] text-text-primary outline-none" value={primaryCurves[cat] || list[0].mnemonic_original} onChange={(e) => onPrimaryChange(cat, e.target.value)}>
                                    {list.map((c) => <option key={c.mnemonic_original} value={c.mnemonic_original}>{c.mnemonic_original}</option>)}
                                </select>
                            </div>
                        </div>
                    </div>
                </div>
            ))}
            {flaggedCurves.length > 0 && (
                <div className={`border-l-3 border-text-disabled bg-surface/50 pl-4 py-3 rounded-r transition-all ${expandedIssues ? 'ring-1 ring-borderColor' : ''}`}>
                    <div className="flex items-center justify-between cursor-pointer" onClick={() => setExpandedIssues(!expandedIssues)}>
                        <div className="flex items-center gap-3">
                            <div className="w-4 h-4 rounded-full border border-text-disabled flex items-center justify-center text-[10px] text-text-disabled">○</div>
                            <span className="text-[14px] font-inter font-medium text-text-primary">{flaggedCurves.length} curves have out-of-range values</span>
                        </div>
                        <div className="flex items-center gap-1 text-[11px] text-accentColor font-medium">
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
                                        <span className="text-[11px] text-text-muted font-jetbrains">{c.data.quality_flags.filter((f: number) => f > 0).length.toLocaleString()} pts out of range</span>
                                    </div>
                                    <div className="flex gap-2">
                                        <button className="h-7 px-3 bg-elevated border border-borderColor rounded text-[11px] text-text-primary">Keep flagged ✓</button>
                                        <button className="h-7 px-3 bg-surface border border-[#238636] rounded text-[11px] text-success">Mark missing</button>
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
