import React, { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useLoadingStore } from '../store/loadingStore';
import { getCategoryLabel } from '../utils/curveCategory';
import WellMetaBlock from './WellMetaBlock';
import CurvesTable from './CurvesTable';
import DataQualityPanel from './DataQualityPanel';
import LoadSummaryCard from './LoadSummaryCard';
import CurveDrawer from './CurveDrawer';

export const AnalyzedState: React.FC = () => {
    const { files, setState } = useLoadingStore(useShallow((s) => ({ files: s.files, setState: s.setState })));
    const [primaryCurves, setPrimaryCurves] = useState<Record<string, string>>({});
    const [selectedCurve, setSelectedCurve] = useState<any>(null);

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
            <div className="w-[55%] flex flex-col h-full border-r border-[#2D3748]">
                <WellMetaBlock wellMeta={wellMeta} fileName={file.name} />
                <div className="mx-[24px] border-b border-[#2D3748]" />
                <CurvesTable curves={curves} groups={groups} onSelectCurve={setSelectedCurve} />
            </div>
            <div className="w-[45%] flex flex-col h-full overflow-hidden">
                <div className="flex-grow flex flex-col min-h-0 overflow-hidden px-8 py-6">
                    <h5 className="flex-shrink-0 text-[11px] font-inter font-medium text-[#64748B] uppercase tracking-[0.08em] mb-6">Data Quality</h5>
                    <div className="flex-grow overflow-y-auto custom-scrollbar pr-2">
                        <DataQualityPanel groups={groups} flaggedCurves={flaggedCurves} primaryCurves={primaryCurves} nullSummary={nullSummary} wellNull={wellMeta.NULL} onPrimaryChange={(cat, val) => setPrimaryCurves((prev) => ({ ...prev, [cat]: val }))} />
                    </div>
                </div>
                <div className="border-t border-[#2D3748]" />
                <LoadSummaryCard wellName={wellMeta.WELL} curveCount={curves.length} pointCount={curves[0]?.data.quality_flags.length || 0} depthFrom={wellMeta.STRT} depthTo={wellMeta.STOP} depthUnit={wellMeta.STRT_UNIT || ''} onLoad={() => setState('COMMITTED')} onCancel={() => setState('IDLE')} />
            </div>
            {selectedCurve && <CurveDrawer curve={selectedCurve} onClose={() => setSelectedCurve(null)} />}
        </div>
    );
};
