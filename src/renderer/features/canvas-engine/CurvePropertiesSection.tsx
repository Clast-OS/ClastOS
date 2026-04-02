import React from 'react';
import type { CurveData, CurveOnTrack } from './models';
import { type CurvePresetId } from './curvePresets';
import CurveIdentitySection from './CurveIdentitySection';
import CurveDisplaySection from './CurveDisplaySection';
import CurveScaleSection from './CurveScaleSection';
import { TextPropertiesFields, RenderOrderButtons } from './propertiesFields';

interface CurveMetadata {
    datasetName?: string;
    pointCount?: number;
    depthFrom?: number;
    depthTo?: number;
}

interface CurvePropertiesSectionProps {
    curve: CurveOnTrack;
    curveData: CurveData | null;
    curveMetadata: CurveMetadata | null;
    onUpdateCurve: (updates: Partial<CurveOnTrack>) => void;
    onApplyPreset: (presetId: CurvePresetId) => void;
    onRemoveCurve: () => void;
    onReorderCurve?: (direction: -1 | 1) => void;
    curveIndex?: number;
    totalCurves?: number;
}

const CurvePropertiesSection: React.FC<CurvePropertiesSectionProps> = ({
    curve, curveData, curveMetadata, onUpdateCurve, onApplyPreset, onRemoveCurve, onReorderCurve, curveIndex, totalCurves,
}) => (
    <div className="p-4 space-y-6">
        <CurveIdentitySection
            curve={curve}
            datasetName={curveMetadata?.datasetName}
            pointCount={curveMetadata?.pointCount ?? curveData?.pointCount}
            depthFrom={curveMetadata?.depthFrom ?? curveData?.depthFrom}
            depthTo={curveMetadata?.depthTo ?? curveData?.depthTo}
        />
        <CurveDisplaySection curve={curve} onUpdateCurve={onUpdateCurve} />
        <CurveScaleSection curve={curve} onUpdateCurve={onUpdateCurve} onApplyPreset={onApplyPreset} />
        <TextPropertiesFields
            fontSize={curve.labelFontSize ?? 11}
            fontWeight={curve.labelFontWeight}
            fontStyle={curve.labelFontStyle}
            onFontSizeChange={(size) => onUpdateCurve({ labelFontSize: size })}
            onFontWeightChange={(weight) => onUpdateCurve({ labelFontWeight: weight })}
            onFontStyleChange={(style) => onUpdateCurve({ labelFontStyle: style })}
        />
        <section className="space-y-2">
            <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Data Quality</div>
            <div className="font-jetbrains text-sm text-[#E5E7EB] space-y-1">
                <div>Valid: {(curveData?.pointCount ?? 0) - (curveData?.nullCount ?? 0)}</div>
                <div>Null: {curveData?.nullCount ?? 0}</div>
                <div>Suspect: {curveData?.qualityFlags.filter((flag) => flag === 1).length ?? 0}</div>
            </div>
        </section>
        <RenderOrderButtons curveIndex={curveIndex} totalCurves={totalCurves} onReorderCurve={onReorderCurve} />
        <section className="space-y-2">
            <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Actions</div>
            <button type="button" onClick={onRemoveCurve} className="w-full px-3 py-2 bg-[#161B22] border border-[#2D3748] rounded-[6px] text-left text-[#FCA5A5] font-inter">Remove from track</button>
        </section>
    </div>
);

export default CurvePropertiesSection;
