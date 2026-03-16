/* 
 * Agent Analysis:
 * - New component requested in plan: `SelectionInsight`.
 * - Integration: Reads from `appStore.selectedDepths` and shows basic selection metrics.
 */

import { useAppStore } from '../../../stores/appStore';
import { Crosshair } from 'lucide-react';

export default function SelectionInsight() {
    const { selectedDepths, selectionColor } = useAppStore();
    if (!selectedDepths || selectedDepths.length === 0) return null;

    return (
        <div className="absolute left-1/2 -translate-x-1/2 bottom-12 z-50 bg-[#1A1D27]/95 backdrop-blur border border-slate-700 px-4 py-2 rounded-full shadow-2xl flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: selectionColor || '#8B5CF6' }}>
                <Crosshair className="w-3.5 h-3.5" /> 
                <span>Selection Active</span>
            </div>
            <div className="w-px h-3 bg-slate-700"></div>
            <div className="text-xs text-slate-400 font-mono">
                {selectedDepths.length} {selectedDepths.length === 1 ? 'depth' : 'depths'} selected
            </div>
        </div>
    );
}
