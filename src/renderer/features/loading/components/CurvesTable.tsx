import React, { useState } from 'react';
import type { LasCurve } from '../types';
import { getCategoryLabel, CATEGORY_COLORS } from '../utils/curveCategory';

interface Props {
    curves: LasCurve[];
    groups: Record<string, LasCurve[]>;
}

const CurvesTable: React.FC<Props & { onSelectCurve: (c: LasCurve) => void }> = ({ curves, groups, onSelectCurve }) => {
    const [showDetails, setShowDetails] = useState(false);
    return (
        <div className="flex-grow flex flex-col min-h-0 pt-2">
            <div className="flex-shrink-0 flex items-center justify-between px-[24px] py-[12px] pb-[8px]">
                <span className="text-[11px] font-inter font-medium text-text-muted uppercase tracking-[0.05em]">Curves</span>
                <div className="flex items-center gap-3">
                    <span className="text-[11px] font-inter font-normal text-text-muted">{curves.length} curves</span>
                    <button onClick={() => setShowDetails(!showDetails)} className="text-[11px] text-accentColor hover:underline font-inter font-normal">{showDetails ? 'Hide details' : 'Show details'}</button>
                </div>
            </div>
            <div className="flex-grow overflow-y-auto custom-scrollbar px-[24px]">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="text-text-muted text-[10px] uppercase tracking-[0.08em] font-medium border-b border-borderColor">
                            <th className="px-2 py-2">Name</th>
                            <th className="px-2 py-2 text-center">Unit</th>
                            <th className="px-2 py-2 text-right">Category</th>
                            {showDetails && <><th className="px-2 py-2 text-right">Points</th><th className="px-2 py-2 text-right">Issues</th><th className="px-2 py-2 text-right">Original</th></>}
                        </tr>
                    </thead>
                    <tbody>
                        {curves.map((c: any, i: number) => {
                            const cat = getCategoryLabel(c.mnemonic_standard || c.mnemonic_original);
                            const color = CATEGORY_COLORS[cat] || CATEGORY_COLORS['Other'];
                            const isRelated = (groups[cat] || []).length > 1;
                            return (
                                <tr key={i} title={c.mnemonic_original !== c.mnemonic_standard ? `Original: ${c.mnemonic_original}` : ''} onClick={() => onSelectCurve(c)} className="h-[36px] group hover:bg-[#1A2030] border-b border-elevated/30 transition-colors cursor-pointer">
                                    <td className="px-2 py-1 relative">
                                        <div className="flex items-center gap-3">
                                            <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
                                            <span className="text-[13px] font-inter font-medium text-text-primary">{c.mnemonic_standard || c.mnemonic_original}</span>
                                        </div>
                                        {isRelated && <div className="absolute left-[-16px] top-1 bottom-1 w-[2px]" style={{ backgroundColor: color }} />}
                                    </td>
                                    <td className="px-2 py-1 text-center font-jetbrains text-text-muted text-[11px]">{c.unit_original || '—'}</td>
                                    <td className="px-2 py-1 text-right"><span className="text-text-secondary text-[12px] font-inter font-normal">{cat}</span></td>
                                    {showDetails && <>
                                        <td className="px-2 py-1 text-right font-jetbrains text-text-muted text-[11px]">{c.data.quality_flags.length.toLocaleString()}</td>
                                        <td className="px-2 py-1 text-right">{c.data.quality_flags.some((f: number) => f > 0) ? <span className="text-warning font-jetbrains text-[11px]">⚠ {c.data.quality_flags.filter((f: number) => f > 0).length}</span> : <span className="text-success font-jetbrains text-[11px]">✓</span>}</td>
                                        <td className="px-2 py-1 text-right font-jetbrains text-text-muted text-[11px] italic truncate max-w-[100px]">{c.mnemonic_original}</td>
                                    </>}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default CurvesTable;
