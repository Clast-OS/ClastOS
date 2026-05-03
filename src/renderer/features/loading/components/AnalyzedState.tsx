import React, { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useLoadingStore } from '../store/loadingStore';
import { getCategoryLabel } from '../utils/curveCategory';
import type { LasCurve } from '../types';
import WellMetaBlock from './WellMetaBlock';
import CurvesTable from './CurvesTable';
import DataQualityPanel from './DataQualityPanel';
import { LoadSummaryCard } from './LoadSummaryCard';
import CurveDrawer from './CurveDrawer';

export const AnalyzedState: React.FC = () => {
    const { files } = useLoadingStore(useShallow((s) => ({ files: s.files })));
    const [primaryCurves, setPrimaryCurves] = useState<Record<string, string>>({});
    const [selectedCurve, setSelectedCurve] = useState<LasCurve | null>(null);

    if (files.length === 0) return null;
    const file = files[0];
    const parserResult = file.analysis?.parser_result;
    const curves: LasCurve[] = parserResult?.curves || [];
    const wellMeta = parserResult?.well_metadata;
    const nullSummary = parserResult?.null_summary || { declared_null_count: 0 };

    const groups: Record<string, LasCurve[]> = {};
    curves.forEach((c: LasCurve) => {
        const cat = getCategoryLabel(c.mnemonic_standard || c.mnemonic_original);
        if (!groups[cat]) groups[cat] = [];
        groups[cat].push(c);
    });
    const flaggedCurves = curves.filter((c: LasCurve) => c.data.quality_flags.some((f: number) => f > 0));

    return (
        <div className="flex h-full w-full gap-8 overflow-hidden">
            <div className="w-[55%] flex flex-col h-full border-r border-borderColor">
                <WellMetaBlock wellMeta={wellMeta || {}} fileName={file.name} />
                <div className="mx-[24px] border-b border-borderColor" />
                <CurvesTable curves={curves} groups={groups} onSelectCurve={setSelectedCurve} />
            </div>
            <div className="w-[45%] flex flex-col h-full overflow-hidden">
                <div className="flex-grow flex flex-col min-h-0 overflow-hidden px-8 py-6">
                    <h5 className="flex-shrink-0 text-[11px] font-inter font-medium text-text-muted uppercase tracking-[0.08em] mb-6">Data Quality</h5>
                    <div className="flex-grow overflow-y-auto custom-scrollbar pr-2">
                        <DataQualityPanel groups={groups} flaggedCurves={flaggedCurves} primaryCurves={primaryCurves} nullSummary={nullSummary} wellNull={String(wellMeta?.NULL || '')} onPrimaryChange={(cat, val) => setPrimaryCurves((prev) => ({ ...prev, [cat]: val }))} />
                    </div>
                </div>
                <div className="border-t border-borderColor" />
                <LoadSummaryCard files={files} />
            </div>
            {selectedCurve && <CurveDrawer curve={selectedCurve} onClose={() => setSelectedCurve(null)} />}
        </div>
    );
};
