import React from 'react';
import type { LasCurve } from '../types';
import { ChevronRight } from 'lucide-react';
import { MetaRow } from './MetaRow';
import { getCategoryLabel } from '../utils/curveCategory';

interface Props {
    curve: LasCurve;
    onClose: () => void;
}

const CurveDrawer: React.FC<Props> = ({ curve, onClose }) => (
    <div className="absolute inset-y-0 right-0 w-[400px] bg-base border-l border-borderColor shadow-2xl z-20 flex flex-col p-6 animate-in slide-in-from-right duration-200">
        <div className="flex items-center justify-between mb-8">
            <h3 className="text-[18px] font-semibold text-text-primary font-inter">{curve.mnemonic_original}</h3>
            <button onClick={onClose} className="p-1 hover:bg-elevated rounded-full text-text-secondary transition-colors"><ChevronRight size={20} /></button>
        </div>
        <div className="space-y-6 overflow-y-auto custom-scrollbar pr-2">
            <section>
                <h6 className="text-[11px] font-medium text-text-secondary uppercase tracking-[0.08em] mb-3">Identification</h6>
                <div className="space-y-2">
                    <MetaRow label="Mnemonic" value={curve.mnemonic_original} isMono />
                    <MetaRow label="Standard" value={curve.mnemonic_standard || '—'} isMono />
                    <MetaRow label="Category" value={getCategoryLabel(curve.mnemonic_standard || curve.mnemonic_original)} />
                    <MetaRow label="Unit" value={curve.unit_original || '—'} isMono />
                </div>
            </section>
            <section className="border-t border-borderColor pt-6">
                <h6 className="text-[11px] font-medium text-text-secondary uppercase tracking-[0.08em] mb-3">Statistics</h6>
                <div className="space-y-2">
                    <MetaRow label="Points" value={curve.data.quality_flags.length.toLocaleString()} isMono />
                    <MetaRow label="Flagged" value={curve.data.quality_flags.filter((f: number) => f > 0).length.toLocaleString()} isMono />
                    <MetaRow label="Min" value={curve.data.min?.toFixed(2) || '—'} isMono />
                    <MetaRow label="Max" value={curve.data.max?.toFixed(2) || '—'} isMono />
                    <MetaRow label="Mean" value={curve.data.mean?.toFixed(2) || '—'} isMono />
                </div>
            </section>
        </div>
        <div className="mt-auto pt-6 border-t border-borderColor flex justify-end">
            <button onClick={onClose} className="px-5 py-2 bg-borderColor hover:bg-[#3B4252] text-white rounded font-medium text-sm transition-colors">Close</button>
        </div>
    </div>
);

export default CurveDrawer;
