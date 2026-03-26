import React, { useState, useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useLoadingStore } from '../store/loadingStore';
import { useProjectStore } from '../../../shared/stores/projectStore';
import { Check } from 'lucide-react';

const UNIT_PATTERNS = [
  /^ft$/i, /^m$/i, /^meters$/i, /^feet$/i, /^deg$/i, /^gapi$/i,
  /^ohmm$/i, /^us\/ft$/i, /^g\/cc$/i, /^v\/v$/i, /^%$/i, /^\s*$/,
  /^in$/i, /^psi$/i, /^bar$/i
];

export const ConfirmedState: React.FC = () => {
  const { files, setState, setFormationColumn, setDepthColumn, setFormationTopsWellId, setDataStartRow, dataStartRow, setDetectedDepthUnit } = useLoadingStore(useShallow((s) => ({ files: s.files, setState: s.setState, setFormationColumn: s.setFormationColumn, setDepthColumn: s.setDepthColumn, setFormationTopsWellId: s.setFormationTopsWellId, setDataStartRow: s.setDataStartRow, dataStartRow: s.dataStartRow, setDetectedDepthUnit: s.setDetectedDepthUnit })));
  const { wells, activeProject } = useProjectStore(useShallow((s) => ({ wells: s.wells, activeProject: s.activeProject })));
  const [isCsv, setIsCsv] = useState(false);
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [formCol, setFormCol] = useState('');
  const [depthCol, setDepthCol] = useState('');
  const [selectedWellId, setSelectedWellId] = useState('');
  const [detectedUnitsRow, setDetectedUnitsRow] = useState<string[]>([]);
  const [isUnitsRow, setIsUnitsRow] = useState(false);
  const [normalizedDepthUnit, setNormalizedDepthUnit] = useState<string | null>(null);

  useEffect(() => {
    // ALL constants declared first to avoid temporal dead zone
    const formCandidates = ['formation', 'formation_name', 'formation_top', 'formation top', 'formation tops', 'top name', 'zone name', 'name', 'marker', 'horizon'];
    const depthCandidates = ['depth', 'md', 'tvd', 'md_m', 'md_ft', 'measured_depth', 'top_depth'];

    const file = files[0];
    if (!file) return;
    const isFormationCsv = file.name.toLowerCase().endsWith('.csv');
    setIsCsv(isFormationCsv);
    console.log('[CONFIRMED] File:', file.name, 'isCsv:', isFormationCsv, 'rawContent:', file.rawContent ? 'present' : 'missing');
    if (isFormationCsv && file.rawContent) {
      const lines = file.rawContent.split('\n').filter(l => l.trim());
      const firstLine = lines[0] || '';
      const delimiter = firstLine.includes(';') ? ';' : firstLine.includes('\t') ? '\t' : ',';
      const headers = firstLine.split(delimiter)
        .map(h => h.trim().replace(/^"|"$/g, ''))
        .filter(Boolean);
      setCsvHeaders(headers);
      console.log('[CONFIRMED] CSV headers:', headers);

      // Check if row 2 looks like a units row
      const row2 = lines[1] || '';
      const row2Values = row2.split(delimiter)
        .map((v: string) => v.trim().replace(/^"|"$/g, ''));
      const unitsDetected = row2Values.length > 0 && row2Values.every((v: string) =>
        v === '' ||
        UNIT_PATTERNS.some(p => p.test(v)) ||
        (v.length < 8 && isNaN(Number(v)))
      );
      setIsUnitsRow(unitsDetected);
      setDetectedUnitsRow(row2Values);
      const detectedDataStartRow = unitsDetected ? 3 : 2;
      setDataStartRow(detectedDataStartRow);
      console.log('[CONFIRMED] Units row detected:', unitsDetected, 'row2Values:', row2Values, 'dataStartRow:', detectedDataStartRow);

      // Extract depth unit from the units row
      const depthColIndex = headers.findIndex(h => depthCandidates.includes(h.toLowerCase()));
      const rawDepthUnit = depthColIndex >= 0
        ? row2Values[depthColIndex]?.toLowerCase().trim() ?? ''
        : '';
      const normalizedUnit =
        ['ft', 'feet', 'foot'].includes(rawDepthUnit) ? 'ft'
        : ['m', 'meters', 'metre', 'metres'].includes(rawDepthUnit) ? 'm'
        : null;
      setNormalizedDepthUnit(normalizedUnit);
      setDetectedDepthUnit(normalizedUnit);
      console.log('[CONFIRMED] Depth unit detected:', rawDepthUnit, 'normalized:', normalizedUnit);

      // Auto-detect
      const autoForm = headers.find(h => formCandidates.includes(h.toLowerCase())) || '';
      const autoDepth = headers.find(h => depthCandidates.includes(h.toLowerCase())) || '';
      setFormCol(autoForm);
      setDepthCol(autoDepth);
      setFormationColumn(autoForm || null);
      setDepthColumn(autoDepth || null);
      console.log('[CONFIRMED] Auto-detected - formCol:', autoForm, 'depthCol:', autoDepth);
    }
  }, [files, setFormationColumn, setDepthColumn, setDataStartRow]);

    const handleFormColChange = (val: string) => {
        setFormCol(val);
        setFormationColumn(val || null);
    };
    const handleDepthColChange = (val: string) => {
        setDepthCol(val);
        setDepthColumn(val || null);
    };

    const handleLoad = () => {
        setState('COMMITTED');
    };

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
                            <div className="bg-green-500/10 p-1 rounded-full">
                                <Check size={14} className="text-green-500" />
                            </div>
                            <div>
                                <p className="text-sm text-white font-medium">Well: {file.analysis?.parser_result.well_metadata.WELL || file.name}</p>
                                <p className="text-xs text-gray-500">
                                    {file.analysis?.parser_result.curves.length} curves, {file.analysis?.parser_result.curves[0]?.data.values.length} data points
                                </p>
                            </div>
                        </li>
                    ))}
                </ul>
                <div className="pt-4 border-t border-[#30363D] text-xs text-gray-500">
                    <p>Original files are preserved in the immutable vault.</p>
                </div>
            </div>

  {isCsv && (
    <div className="bg-[#1E2530] w-full p-4 rounded-md border border-[#30363D] space-y-2">
      <label className="text-xs text-gray-400 block">Assign tops to well</label>
      <select
        value={selectedWellId}
        onChange={e => {
          setSelectedWellId(e.target.value);
          setFormationTopsWellId(e.target.value || null);
        }}
        className="w-full bg-[#0F1117] border border-[#30363D] text-white text-sm rounded px-2 py-1.5"
      >
        <option value="">Select well...</option>
        {wells.map(w => (
          <option key={w.well_id} value={w.well_id}>
            {w.well_name}
          </option>
        ))}
      </select>
    </div>
    )}

    {isCsv && isUnitsRow && (
    <div className="bg-amber-500/10 border border-amber-500/30 rounded px-3 py-2 text-xs text-amber-300 w-full">
      Row 2 looks like units: [{detectedUnitsRow.join(', ')}]
      <br />
      Data will start from row {dataStartRow}.
      <button
        onClick={() => setDataStartRow(dataStartRow === 3 ? 2 : 3)}
        className="ml-2 underline hover:text-amber-100"
      >
        Change to row {dataStartRow === 3 ? 2 : 3}
      </button>
    </div>
    )}

    {isCsv && normalizedDepthUnit && activeProject && (() => {
      const rawProjectUnit = activeProject.unit_system ?? 'm';
      const projectUnit = ['ft', 'feet', 'foot', 'FT', 'Ft'].includes(rawProjectUnit) ? 'ft' : 'm';
      const showWarning = normalizedDepthUnit.toLowerCase() !== projectUnit.toLowerCase();
      
      if (!showWarning) return null;
      
      return (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded px-3 py-2 text-xs text-amber-300 w-full">
          <p>⚠ Depth unit mismatch</p>
          <p>CSV: <strong>{normalizedDepthUnit.toUpperCase()}</strong>
             · Project: <strong>{projectUnit.toUpperCase()}</strong></p>
          <p>Depths will be converted automatically.</p>
        </div>
      );
    })()}

    {isCsv && (
    <div className="bg-[#1E2530] w-full p-4 rounded-md border border-[#30363D] space-y-3">
      <p className="text-sm text-white font-medium">Map CSV columns</p>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="text-xs text-gray-400 mb-1 block">Column with formation names (e.g. "Formation Top")</label>
                            <select
                                value={formCol}
                                onChange={e => handleFormColChange(e.target.value)}
                                className="w-full bg-[#0F1117] border border-[#30363D] text-white text-sm rounded px-2 py-1.5"
                            >
                                <option value="">Select column...</option>
                                {csvHeaders.map(h => (
                                    <option key={h} value={h}>{h}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="text-xs text-gray-400 mb-1 block">Column with depth values (e.g. "Depth" or "MD")</label>
                            <select
                                value={depthCol}
                                onChange={e => handleDepthColChange(e.target.value)}
                                className="w-full bg-[#0F1117] border border-[#30363D] text-white text-sm rounded px-2 py-1.5"
                            >
                                <option value="">Select column...</option>
                                {csvHeaders.map(h => (
                                    <option key={h} value={h}>{h}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>
            )}

            <div className="flex items-center space-x-4 w-full">
                <button
                    onClick={handleLoad}
                    disabled={!canLoad}
                    className={`flex-1 bg-blue-600 hover:bg-blue-500 text-white font-semibold py-3 rounded-md shadow-lg transition-all ${!canLoad ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                    Load Now
                </button>
                <button
                    onClick={() => setState('ANALYZED')}
                    className="px-8 bg-[#2D3748] hover:bg-[#3D4859] text-gray-300 font-medium py-3 rounded-md transition-all"
                >
                    Back
                </button>
            </div>
        </div>
    );
};
