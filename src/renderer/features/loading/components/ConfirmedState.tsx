import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useLoadingStore } from '../store/loadingStore';
import { useProjectStore } from '../../../shared/stores/projectStore';
import { useCsvColumnDetection } from '../hooks/useCsvColumnDetection';
import { LoadSummaryCard } from './LoadSummaryCard';
import { LoadActions } from './LoadActions';

export const ConfirmedState: React.FC = () => {
    const s = useLoadingStore(useShallow((st) => ({
        files: st.files, setState: st.setState, setFormationColumn: st.setFormationColumn,
        setDepthColumn: st.setDepthColumn, setFormationTopsWellId: st.setFormationTopsWellId,
        setDataStartRow: st.setDataStartRow, dataStartRow: st.dataStartRow, setDetectedDepthUnit: st.setDetectedDepthUnit
    })));
    const { wells, activeProject } = useProjectStore(useShallow((st) => ({ wells: st.wells, activeProject: st.activeProject })));
    const [selectedWellId, setSelectedWellId] = React.useState('');

    const { isCsv, csvHeaders, formCol, depthCol, detectedUnitsRow, isUnitsRow, normalizedDepthUnit, setFormCol, setDepthCol } = useCsvColumnDetection(s.files[0], {
        setFormationColumn: s.setFormationColumn, setDepthColumn: s.setDepthColumn, setDataStartRow: s.setDataStartRow, setDetectedDepthUnit: s.setDetectedDepthUnit
    });

    const projectUnit = ['ft', 'feet', 'foot', 'FT', 'Ft'].includes(activeProject?.unit_system ?? '') ? 'ft' : 'm';
    const canLoad = !isCsv || (formCol && depthCol && selectedWellId);

    return (
        <div className="max-w-2xl mx-auto flex flex-col items-center text-center space-y-6 py-4">
            <div className="space-y-2">
                <h4 className="text-xl font-semibold text-white">Ready to Load</h4>
                <p className="text-sm text-gray-400">Everything looks good. Confirm your load below.</p>
            </div>
            <LoadSummaryCard files={s.files} />
            {isCsv && (
                <div className="w-full space-y-4">
                    <div className="bg-[#1E2530] p-4 rounded-md border border-[#30363D] space-y-2 text-left">
                        <label className="text-xs text-gray-400 block">Assign tops to well</label>
                        <select value={selectedWellId} onChange={(e) => { setSelectedWellId(e.target.value); s.setFormationTopsWellId(e.target.value || null); }} className="w-full bg-[#0F1117] border border-[#30363D] text-white text-sm rounded px-2 py-1.5 outline-none">
                            <option value="">Select well...</option>
                            {wells.map((w) => <option key={w.well_id} value={w.well_id}>{w.well_name}</option>)}
                        </select>
                    </div>
                    {isUnitsRow && (
                        <div className="bg-amber-500/10 border border-amber-500/30 rounded px-3 py-2 text-xs text-amber-300 text-left">
                            Row 2 looks like units: [{detectedUnitsRow.join(', ')}]. Data starts row {s.dataStartRow}.
                            <button onClick={() => s.setDataStartRow(s.dataStartRow === 3 ? 2 : 3)} className="ml-2 underline hover:text-amber-100">Change to row {s.dataStartRow === 3 ? 2 : 3}</button>
                        </div>
                    )}
                    {normalizedDepthUnit && normalizedDepthUnit.toLowerCase() !== projectUnit && (
                        <div className="bg-amber-500/10 border border-amber-500/30 rounded px-3 py-2 text-xs text-amber-300 text-left">
                            ⚠ Unit mismatch (CSV: {normalizedDepthUnit.toUpperCase()} · Proj: {projectUnit.toUpperCase()}). Auto-conversion applied.
                        </div>
                    )}
                    <div className="bg-[#1E2530] p-4 rounded-md border border-[#30363D] space-y-3 text-left">
                        <p className="text-sm text-white font-medium">Map CSV columns</p>
                        <div className="grid grid-cols-2 gap-3">
                            {[{ label: 'Formation Names', value: formCol, onChange: setFormCol }, { label: 'Depth Values', value: depthCol, onChange: setDepthCol }].map(({ label, value, onChange }) => (
                                <div key={label}>
                                    <label className="text-xs text-gray-400 mb-1 block">{label}</label>
                                    <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full bg-[#0F1117] border border-[#30363D] text-white text-sm rounded px-2 py-1.5 outline-none">
                                        <option value="">Select column...</option>
                                        {csvHeaders.map((h) => <option key={h} value={h}>{h}</option>)}
                                    </select>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}
            <LoadActions canLoad={!!canLoad} onLoad={() => s.setState('COMMITTED')} onBack={() => s.setState('ANALYZED')} />
        </div>
    );
};
