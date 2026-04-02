import React from 'react';
import type { LasCurve } from '../types';
import { QualityMetrics } from './QualityMetrics';
import { QualityWarnings } from './QualityWarnings';

interface Props {
    groups: Record<string, LasCurve[]>;
    flaggedCurves: LasCurve[];
    primaryCurves: Record<string, string>;
    nullSummary: { declared_null_count?: number };
    wellNull: string;
    onPrimaryChange: (cat: string, value: string) => void;
}

const DataQualityPanel: React.FC<Props> = ({ groups, flaggedCurves, primaryCurves, nullSummary, wellNull, onPrimaryChange }) => {
    const hasIssues = flaggedCurves.length > 0 || Object.values(groups).some((g) => g.length > 1);

    if (!hasIssues) {
        return <QualityMetrics wellNull={wellNull} nullCount={nullSummary.declared_null_count ?? 0} />;
    }

    return (
        <QualityWarnings
            groups={groups}
            flaggedCurves={flaggedCurves}
            primaryCurves={primaryCurves}
            onPrimaryChange={onPrimaryChange}
        />
    );
};

export default DataQualityPanel;
