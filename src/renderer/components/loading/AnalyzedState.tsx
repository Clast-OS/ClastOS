import React, { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useLoadingStore } from '../../stores/loadingStore';
import {
    ChevronRight,
    AlertCircle,
    CheckCircle2
} from 'lucide-react';

const CATEGORY_COLORS: Record<string, string> = {
    'Gamma Ray': '#10B981',
    'Resistivity': '#3B82F6',
    'Density': '#F59E0B',
    'Neutron': '#8B5CF6',
    'Sonic': '#EF4444',
    'Caliper': '#94A3B8',
    'Depth': '#2D3748',
    'Other': '#4B5563'
};

const getCategoryLabel = (mnemonic: string): string => {
    const m = (mnemonic || '').toUpperCase();
    if (m === 'DEPTH' || m === 'DEPT') return 'Depth';
    if (m.includes('GR') || m.includes('GAMMA')) return 'Gamma Ray';

    // Resistivity: Standard aliases and inductions
    const resistivityMnemonics = ['RDEP', 'RMED', 'RSHA', 'RT', 'RXO', 'ILD', 'ILM', 'LLD', 'LLS'];
    if (resistivityMnemonics.some(prefix => m.startsWith(prefix)) || m.includes('RES')) return 'Resistivity';

    if (m.includes('DEN') || m.includes('RHOB')) return 'Density';
    if (m.includes('NPHI') || m.includes('NEU')) return 'Neutron';

    // Sonic: Standard aliases for acoustic logs
    const sonicMnemonics = ['AC', 'DT', 'DTC', 'DTS', 'DTCO'];
    if (sonicMnemonics.some(prefix => m.startsWith(prefix)) || m.includes('SON')) return 'Sonic';

    if (m.includes('CAL')) return 'Caliper';
    return 'Other';
};

export const AnalyzedState: React.FC = () => {
    const { files, setState } = useLoadingStore(useShallow((s) => ({ files: s.files, setState: s.setState })));
    const [showDetails, setShowDetails] = useState(false);
    const [expandedIssues, setExpandedIssues] = useState(false);
    const [primaryCurves, setPrimaryCurves] = useState<Record<string, string>>({});
    const [selectedCurve, setSelectedCurve] = useState<any>(null);

    const handleLoad = () => {
        // We no longer need jobId for the commit as we use the vault path directly.
        setState('COMMITTED');
        // CommittedState will handle the actual fetch to /load/commit
    };

    if (files.length === 0) return null;
    const file = files[0];
    const parserResult = file.analysis?.parser_result;
    const curves = parserResult?.curves || [];
    const wellMeta = parserResult?.well_metadata || {};
    const nullSummary = parserResult?.null_summary || {};

    const groups: Record<string, any[]> = {};
    curves.forEach((c: any) => {
        const cat = getCategoryLabel(c.mnemonic_standard || c.mnemonic_original);
        if (!groups[cat]) groups[cat] = [];
        groups[cat].push(c);
    });

    const flaggedCurves = curves.filter((c: any) => c.data.quality_flags.some((f: any) => f > 0));

    return (
        <div className="flex h-full w-full gap-8 overflow-hidden">
            {/* ZONE 2 - LEFT PANEL (55%) */}
            <div className="w-[55%] flex flex-col h-full border-r border-[#2D3748]">
                {/* Well Metadata Block */}
                <div className="px-[24px] pt-[20px] pb-[16px]">
                    <div className="grid grid-cols-2 gap-x-8 gap-y-4">
                        <div className="space-y-1">
                            <span className="block text-[11px] text-[#64748B] font-inter font-normal">Well</span>
                            <span className="block text-[16px] font-semibold text-[#F0F4F8] font-inter leading-tight">
                                {wellMeta.WELL || 'Unknown'}
                            </span>
                        </div>
                        <div className="space-y-1">
                            <span className="block text-[11px] text-[#64748B] font-inter font-normal">Depth</span>
                            <span className="block text-[13px] text-[#F0F4F8] font-inter font-normal">
                                {`${wellMeta.STRT?.toFixed(1) || '—'} – ${wellMeta.STOP?.toFixed(1) || '—'} ${wellMeta.STRT_UNIT || ''}`}
                            </span>
                        </div>
                        <div className="space-y-1">
                            <span className="block text-[11px] text-[#64748B] font-inter font-normal">Sample rate</span>
                            <span className="block text-[13px] text-[#F0F4F8] font-inter font-normal">
                                {`${wellMeta.STEP?.toFixed(3) || '—'} ${wellMeta.STRT_UNIT || ''}`}
                            </span>
                        </div>
                        <div className="space-y-1">
                            <span className="block text-[11px] text-[#64748B] font-inter font-normal">File</span>
                            <span className="block text-[12px] text-[#94A3B8] font-inter font-normal truncate max-w-[200px]" title={file.name}>
                                {file.name}
                            </span>
                        </div>
                        {wellMeta.UWI && (
                            <div className="space-y-1">
                                <span className="block text-[11px] text-[#64748B] font-inter font-normal">UWI</span>
                                <span className="block text-[13px] text-[#F0F4F8] font-inter font-normal">
                                    {wellMeta.UWI}
                                </span>
                            </div>
                        )}
                    </div>
                </div>

                <div className="mx-[24px] border-b border-[#2D3748]"></div>

                {/* CURVES Section */}
                <div className="flex-grow flex flex-col min-h-0 pt-2">
                    <div className="flex-shrink-0 flex items-center justify-between px-[24px] py-[12px] pb-[8px]">
                        <span className="text-[11px] font-inter font-medium text-[#64748B] uppercase tracking-[0.05em]">
                            Curves
                        </span>
                        <div className="flex items-center gap-3">
                            <span className="text-[11px] font-inter font-normal text-[#64748B]">
                                {curves.length} curves
                            </span>
                            <button
                                onClick={() => setShowDetails(!showDetails)}
                                className="text-[11px] text-[#3B82F6] hover:underline font-inter font-normal"
                            >
                                {showDetails ? 'Hide details' : 'Show details'}
                            </button>
                        </div>
                    </div>

                    <div className="flex-grow overflow-y-auto custom-scrollbar px-[24px]">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="text-[#64748B] text-[10px] uppercase tracking-[0.08em] font-medium border-b border-[#2D3748]">
                                    <th className="px-2 py-2">Name</th>
                                    <th className="px-2 py-2 text-center">Unit</th>
                                    <th className="px-2 py-2 text-right">Category</th>
                                    {showDetails && (
                                        <>
                                            <th className="px-2 py-2 text-right">Points</th>
                                            <th className="px-2 py-2 text-right">Issues</th>
                                            <th className="px-2 py-2 text-right">Original</th>
                                        </>
                                    )}
                                </tr>
                            </thead>
                            <tbody>
                                {curves.map((c: any, i: number) => {
                                    const cat = getCategoryLabel(c.mnemonic_standard || c.mnemonic_original);
                                    const color = CATEGORY_COLORS[cat] || CATEGORY_COLORS['Other'];
                                    const group = groups[cat] || [];
                                    const isRelated = group.length > 1;
                                    const tooltip = c.mnemonic_original !== c.mnemonic_standard ? `Original: ${c.mnemonic_original}` : '';

                                    return (
                                        <tr
                                            key={i}
                                            title={tooltip}
                                            onClick={() => setSelectedCurve(c)}
                                            className="h-[36px] group hover:bg-[#1A2030] border-b border-[#21262D]/30 transition-colors cursor-pointer"
                                        >
                                            <td className="px-2 py-1 relative">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: color }}></div>
                                                    <span className="text-[13px] font-inter font-medium text-[#F0F4F8]">
                                                        {c.mnemonic_standard || c.mnemonic_original}
                                                    </span>
                                                </div>
                                                {isRelated && (
                                                    <div className="absolute left-[-16px] top-1 bottom-1 w-[2px]" style={{ backgroundColor: color }}></div>
                                                )}
                                            </td>
                                            <td className="px-2 py-1 text-center font-jetbrains text-[#64748B] text-[11px]">
                                                {c.unit_original || '—'}
                                            </td>
                                            <td className="px-2 py-1 text-right">
                                                <span className="text-[#94A3B8] text-[12px] font-inter font-normal">{cat}</span>
                                            </td>
                                            {showDetails && (
                                                <>
                                                    <td className="px-2 py-1 text-right font-jetbrains text-[#64748B] text-[11px]">
                                                        {c.data.quality_flags.length.toLocaleString()}
                                                    </td>
                                                    <td className="px-2 py-1 text-right">
                                                        {c.data.quality_flags.some((f: any) => f > 0) ? (
                                                            <span className="text-[#F59E0B] font-jetbrains text-[11px]">⚠ {c.data.quality_flags.filter((f: any) => f > 0).length}</span>
                                                        ) : (
                                                            <span className="text-[#10B981] font-jetbrains text-[11px]">✓</span>
                                                        )}
                                                    </td>
                                                    <td className="px-2 py-1 text-right font-jetbrains text-[#64748B] text-[11px] italic truncate max-w-[100px]">
                                                        {c.mnemonic_original}
                                                    </td>
                                                </>
                                            )}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* ZONE 3 - RIGHT PANEL (45%) */}
            <div className="w-[45%] flex flex-col h-full overflow-hidden">
                {/* CARD A - DATA QUALITY */}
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
                                                        onChange={(e) => setPrimaryCurves({ ...primaryCurves, [cat]: e.target.value })}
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

                <div className="border-t border-[#2D3748]"></div>

                {/* CARD B - LOAD SUMMARY */}
                <div className="px-[20px] pt-[16px] pb-[20px] flex-shrink-0 bg-[#0F1117]">
                    <span className="block text-[11px] font-inter font-medium text-[#64748B] uppercase tracking-[0.08em] mb-2">Ready to load</span>
                    <h4 className="text-[16px] font-inter font-semibold text-[#F0F4F8] mb-1">
                        {wellMeta.WELL || 'Unknown'}
                    </h4>
                    <p className="text-[12px] text-[#94A3B8] font-inter font-normal mb-[12px]">
                        {curves.length} curves · {curves[0]?.data.quality_flags.length.toLocaleString() || 0} points · {wellMeta.STRT?.toFixed(1) || '—'}–{wellMeta.STOP?.toFixed(1) || '—'} {wellMeta.STRT_UNIT || ''}
                    </p>

                    <div className="space-y-[6px]">
                        <button
                            onClick={handleLoad}
                            className="w-full h-[40px] bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-[6px] font-inter font-semibold text-[14px] transition-all"
                        >
                            Load Now
                        </button>
                        <button
                            onClick={() => setState('IDLE')}
                            className="w-full h-[36px] bg-transparent hover:bg-[#1A2030] border border-[#2D3748] text-[#94A3B8] hover:text-[#F0F4F8] rounded-[6px] font-inter font-normal text-[13px] transition-all"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            </div>

            {/* CURVE DRAWER */}
            {selectedCurve && (
                <div
                    className="absolute inset-y-0 right-0 w-[400px] bg-[#0F1117] border-l border-[#2D3748] shadow-2xl z-20 flex flex-col p-6 animate-in slide-in-from-right duration-200"
                >
                    <div className="flex items-center justify-between mb-8">
                        <h3 className="text-[18px] font-semibold text-[#F0F4F8] font-inter">{selectedCurve.mnemonic_original}</h3>
                        <button onClick={() => setSelectedCurve(null)} className="p-1 hover:bg-[#21262D] rounded-full text-[#94A3B8] transition-colors"><ChevronRight size={20} /></button>
                    </div>

                    <div className="space-y-6 overflow-y-auto custom-scrollbar pr-2">
                        <section>
                            <h6 className="text-[11px] font-medium text-[#94A3B8] uppercase tracking-[0.08em] mb-3">Identification</h6>
                            <div className="space-y-2">
                                <MetaRow label="Mnemonic" value={selectedCurve.mnemonic_original} isMono />
                                <MetaRow label="Standard" value={selectedCurve.mnemonic_standard || '—'} isMono />
                                <MetaRow label="Category" value={getCategoryLabel(selectedCurve.mnemonic_standard || selectedCurve.mnemonic_original)} />
                                <MetaRow label="Unit" value={selectedCurve.unit_original || '—'} isMono />
                            </div>
                        </section>

                        <section className="border-t border-[#2D3748] pt-6">
                            <h6 className="text-[11px] font-medium text-[#94A3B8] uppercase tracking-[0.08em] mb-3">Statistics</h6>
                            <div className="space-y-2">
                                <MetaRow label="Points" value={selectedCurve.data.quality_flags.length.toLocaleString()} isMono />
                                <MetaRow label="Flagged" value={selectedCurve.data.quality_flags.filter((f: any) => f > 0).length.toLocaleString()} isMono />
                                <MetaRow label="Min" value={selectedCurve.data.min?.toFixed(2) || '—'} isMono />
                                <MetaRow label="Max" value={selectedCurve.data.max?.toFixed(2) || '—'} isMono />
                                <MetaRow label="Mean" value={selectedCurve.data.mean?.toFixed(2) || '—'} isMono />
                            </div>
                        </section>
                    </div>

                    <div className="mt-auto pt-6 border-t border-[#2D3748] flex justify-end">
                        <button onClick={() => setSelectedCurve(null)} className="px-5 py-2 bg-[#2D3748] hover:bg-[#3B4252] text-white rounded font-medium text-sm transition-colors">Close</button>
                    </div>
                </div>
            )}
        </div>
    );
};

const MetaRow = ({ label, value, isMono }: { label: string, value: string, isMono?: boolean }) => (
    <div className="flex items-baseline gap-4">
        <span className="w-24 text-[12px] text-[#94A3B8]">{label}:</span>
        <span className={`text-[14px] text-[#F0F4F8] ${isMono ? 'font-jetbrains text-[13px]' : 'font-inter'}`}>{value}</span>
    </div>
);
