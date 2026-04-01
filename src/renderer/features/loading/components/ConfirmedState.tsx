import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Check } from 'lucide-react';
import { useLoadingStore } from '../store/loadingStore';
import { useProjectStore } from '../../../shared/stores/projectStore';
import { useCsvColumnDetection } from '../hooks/useCsvColumnDetection';

export const ConfirmedState: React.FC = () => {
    const { files, setState, setFormationColumn, setDepthColumn, setFormationTopsWellId, setDataStartRow, dataStartRow, setDetectedDepthUnit } = useLoadingStore(useShallow((s) => ({ files: s.files, setState: s.setState, setFormationColumn: s.setFormationColumn, setDepthColumn: s.setDepthColumn, setFormationTopsWellId: s.setFormationTopsWellId, setDataStartRow: s.setDataStartRow, dataStartRow: s.dataStartRow, setDetectedDepthUnit: s.setDetectedDepthUnit })));
    const { wells, activeProject } = useProjectStore(useShallow((s) => ({ wells: s.wells, activeProject: s.activeProject })));
    const [selectedWellId, setSelectedWellId] = React.useState('');

    const { isCsv, csvHeaders, formCol, depthCol, detectedUnitsRow, isUnitsRow, normalizedDepthUnit, setFormCol, setDepthCol } = useCsvColumnDetection(files[0], { setFormationColumn, setDepthColumn, setDataStartRow, setDetectedDepthUnit });

    const canLoad = !isCsv || (formCol && depthCol && selectedWellId);

    return (
        <div className="max-w-2xl mx-auto flex flex-col items-center text-center space-y-6 py-4">
            <div className="space-y-2">
                <h4 className="text-xl font-semibold text-white">Ready to Load</h4>
                <p className="text-sm text-gray-400">Everything looks good. Confirm your load below.</p>
            </div>
            <div className="bg-[#1E2530] w-full p-6 rounded-md border border-[#30363D] text-left space-y-4">
                <p className="text-sm text-gray-300">Will be added to <span className="font-bold text-white tracking-widest uppercase">PROJECT HOME</span>:</p>
                <ul className="space-y-3">
                    {files.map((file, i) => (
                        <li key={i} className="flex items-start space-x-3">
                            <div className="bg-green-500/10 p-1 rounded-full"><Check size={14} className="text-green-500" /></div>
                            <div>
                                <p className="text-sm text-white font-medium">Well: {file.analysis?.parser_result.well_metadata.WELL || file.name}</p>
                                <p className="text-xs text-gray-500">{file.analysis?.parser_result.curves.length} curves, {file.analysis?.parser_result.curves[0]?.data.values.length} data points</p>
                            </div>
                        </li>
                    ))}
                </ul>
                <div className="pt-4 border-t border-[#30363D] text-xs text-gray-500"><p>Original files are preserved in the immutable vault.</p></div>
            </div>

            {isCsv && (
                <div className="bg-[#1E2530] w-full p-4 rounded-md border border-[#30363D] space-y-2">
                    <label className="text-xs text-gray-400 block">Assign tops to well</label>
                    <select value={selectedWellId} onChange={(e) => { setSelectedWellId(e.target.value); setFormationTopsWellId(e.target.value || null); }} className="w-full bg-[#0F1117] border border-[#30363D] text-white text-sm rounded px-2 py-1.5">
                        <option value="">Select well...</option>
                        {wells.map((w) => <option key={w.well_id} value={w.well_id}>{w.well_name}</option>)}
                    </select>
                </div>
            )}

            {isCsv && isUnitsRow && (
                <div className="bg-amber-500/10 border border-amber-500/30 rounded px-3 py-2 text-xs text-amber-300 w-full">
                    Row 2 looks like units: [{detectedUnitsRow.join(', ')}]<br />
                    Data will start from row {dataStartRow}.
                    <button onClick={() => setDataStartRow(dataStartRow === 3 ? 2 : 3)} className="ml-2 underline hover:text-amber-100">Change to row {dataStartRow === 3 ? 2 : 3}</button>
                </div>
            )}

            {isCsv && normalizedDepthUnit && activeProject && (() => {
                const projectUnit = ['ft', 'feet', 'foot', 'FT', 'Ft'].includes(activeProject.unit_system ?? '') ? 'ft' : 'm';
                if (normalizedDepthUnit.toLowerCase() === projectUnit) return null;
                return (
                    <div className="bg-amber-500/10 border border-amber-500/30 rounded px-3 py-2 text-xs text-amber-300 w-full">
                        <p>⚠ Depth unit mismatch</p>
                        <p>CSV: <strong>{normalizedDepthUnit.toUpperCase()}</strong> · Project: <strong>{projectUnit.toUpperCase()}</strong></p>
                        <p>Depths will be converted automatically.</p>
                    </div>
                );
            })()}

            {isCsv && (
                <div className="bg-[#1E2530] w-full p-4 rounded-md border border-[#30363D] space-y-3">
                    <p className="text-sm text-white font-medium">Map CSV columns</p>
                    <div className="grid grid-cols-2 gap-3">
                        {[{ label: 'Column with formation names (e.g. "Formation Top")', value: formCol, onChange: setFormCol }, { label: 'Column with depth values (e.g. "Depth" or "MD")', value: depthCol, onChange: setDepthCol }].map(({ label, value, onChange }) => (
                            <div key={label}>
                                <label className="text-xs text-gray-400 mb-1 block">{label}</label>
                                <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full bg-[#0F1117] border border-[#30363D] text-white text-sm rounded px-2 py-1.5">
                                    <option value="">Select column...</option>
                                    {csvHeaders.map((h) => <option key={h} value={h}>{h}</option>)}
                                </select>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            <div className="flex items-center space-x-4 w-full">
                <button onClick={() => setState('COMMITTED')} disabled={!canLoad} className={`flex-1 bg-blue-600 hover:bg-blue-500 text-white font-semibold py-3 rounded-md shadow-lg transition-all ${!canLoad ? 'opacity-50 cursor-not-allowed' : ''}`}>Load Now</button>
                <button onClick={() => setState('ANALYZED')} className="px-8 bg-[#2D3748] hover:bg-[#3D4859] text-gray-300 font-medium py-3 rounded-md transition-all">Back</button>
            </div>
        </div>
    );
};
