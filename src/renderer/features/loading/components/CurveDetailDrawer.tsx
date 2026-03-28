import React from 'react';
import { ChevronRight } from 'lucide-react';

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

export const getCategoryLabel = (mnemonic: string): string => {
    const m = (mnemonic || '').toUpperCase();
    if (m === 'DEPTH' || m === 'DEPT') return 'Depth';
    if (m.includes('GR') || m.includes('GAMMA')) return 'Gamma Ray';

    const resistivityMnemonics = ['RDEP', 'RMED', 'RSHA', 'RT', 'RXO', 'ILD', 'ILM', 'LLD', 'LLS'];
    if (resistivityMnemonics.some(prefix => m.startsWith(prefix)) || m.includes('RES')) return 'Resistivity';

    if (m.includes('DEN') || m.includes('RHOB')) return 'Density';
    if (m.includes('NPHI') || m.includes('NEU')) return 'Neutron';

    const sonicMnemonics = ['AC', 'DT', 'DTC', 'DTS', 'DTCO'];
    if (sonicMnemonics.some(prefix => m.startsWith(prefix)) || m.includes('SON')) return 'Sonic';

    if (m.includes('CAL')) return 'Caliper';
    return 'Other';
};

export { CATEGORY_COLORS };

const MetaRow = ({ label, value, isMono }: { label: string, value: string, isMono?: boolean }) => (
    <div className="flex items-baseline gap-4">
        <span className="w-24 text-[12px] text-[#94A3B8]">{label}:</span>
        <span className={`text-[14px] text-[#F0F4F8] ${isMono ? 'font-jetbrains text-[13px]' : 'font-inter'}`}>{value}</span>
    </div>
);

interface CurveDetailDrawerProps {
    curve: any;
    onClose: () => void;
}

export const CurveDetailDrawer: React.FC<CurveDetailDrawerProps> = ({ curve, onClose }) => (
    <div
        className="absolute inset-y-0 right-0 w-[400px] bg-[#0F1117] border-l border-[#2D3748] shadow-2xl z-20 flex flex-col p-6 animate-in slide-in-from-right duration-200"
    >
        <div className="flex items-center justify-between mb-8">
            <h3 className="text-[18px] font-semibold text-[#F0F4F8] font-inter">{curve.mnemonic_original}</h3>
            <button onClick={onClose} className="p-1 hover:bg-[#21262D] rounded-full text-[#94A3B8] transition-colors"><ChevronRight size={20} /></button>
        </div>

        <div className="space-y-6 overflow-y-auto custom-scrollbar pr-2">
            <section>
                <h6 className="text-[11px] font-medium text-[#94A3B8] uppercase tracking-[0.08em] mb-3">Identification</h6>
                <div className="space-y-2">
                    <MetaRow label="Mnemonic" value={curve.mnemonic_original} isMono />
                    <MetaRow label="Standard" value={curve.mnemonic_standard || '—'} isMono />
                    <MetaRow label="Category" value={getCategoryLabel(curve.mnemonic_standard || curve.mnemonic_original)} />
                    <MetaRow label="Unit" value={curve.unit_original || '—'} isMono />
                </div>
            </section>

            <section className="border-t border-[#2D3748] pt-6">
                <h6 className="text-[11px] font-medium text-[#94A3B8] uppercase tracking-[0.08em] mb-3">Statistics</h6>
                <div className="space-y-2">
                    <MetaRow label="Points" value={curve.data.quality_flags.length.toLocaleString()} isMono />
                    <MetaRow label="Flagged" value={curve.data.quality_flags.filter((f: any) => f > 0).length.toLocaleString()} isMono />
                    <MetaRow label="Min" value={curve.data.min?.toFixed(2) || '—'} isMono />
                    <MetaRow label="Max" value={curve.data.max?.toFixed(2) || '—'} isMono />
                    <MetaRow label="Mean" value={curve.data.mean?.toFixed(2) || '—'} isMono />
                </div>
            </section>
        </div>

        <div className="mt-auto pt-6 border-t border-[#2D3748] flex justify-end">
            <button onClick={onClose} className="px-5 py-2 bg-[#2D3748] hover:bg-[#3B4252] text-white rounded font-medium text-sm transition-colors">Close</button>
        </div>
    </div>
);
