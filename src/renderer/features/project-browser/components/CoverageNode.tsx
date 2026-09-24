// INVARIANT: Must be a module-level component (not defined inside another component).
// Read-only inventory node: family presence + validity per well, lazy-loaded
// on expand and invalidated by the project-browser refresh event.
import React, { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, PanelTopOpen, Table2 } from 'lucide-react';
import { fetchBackendJson } from '../../../lib/backendClient';

interface CoverageFamily {
    family: string;
    curves: number;
    depth_from: number | null;
    depth_to: number | null;
    valid: number;
    total: number;
    pct_valid: number;
}

interface CoverageCurve {
    curve_name: string;
    family: string;
    unit: string;
    depth_from: number | null;
    depth_to: number | null;
    point_count: number;
    valid: number;
    total: number;
    pct_valid: number;
}

interface CoverageResponse {
    wells: { well_id: string; well_name: string; curve_count: number; families: CoverageFamily[] }[];
    curves?: CoverageCurve[];
}

interface Props {
    wellId: string;
    wellName: string;
    selectedNode: string | null;
    expandedNodes: Record<string, boolean>;
    onToggleNode: (id: string, e: React.MouseEvent) => void;
    onOpenCoverage: (wellId: string, wellName: string) => void;
}

const CoverageNode: React.FC<Props> = ({ wellId, wellName, selectedNode, expandedNodes, onToggleNode, onOpenCoverage }) => {
    const id = `coverage-${wellId}`;
    const isExpanded = expandedNodes[id];
    const isSelected = selectedNode === id;
    const [families, setFamilies] = useState<CoverageFamily[] | null>(null);
    const [error, setError] = useState(false);

    const load = useCallback(async () => {
        try {
            const data = await fetchBackendJson<CoverageResponse>(`/project/coverage?well_id=${encodeURIComponent(wellId)}`);
            const well = data.wells.find((w) => w.well_id === wellId) ?? data.wells[0];
            setFamilies(well ? well.families : []);
            setError(false);
        } catch {
            setError(true);
        }
    }, [wellId]);

    useEffect(() => {
        if (!isExpanded) return;
        setFamilies(null);
        void load();
    }, [isExpanded, load]);

    useEffect(() => {
        const invalidate = () => {
            if (expandedNodes[id]) void load();
            else setFamilies(null);
        };
        window.addEventListener('clastos:project-browser-refreshed', invalidate);
        return () => window.removeEventListener('clastos:project-browser-refreshed', invalidate);
    }, [id, expandedNodes, load]);

    const summary = families === null ? '' : `${families.length} families`;
    return (
        <div>
            <div title="Open data coverage pane" onClick={(e) => { onOpenCoverage(wellId, wellName); onToggleNode(id, e); }} className={`flex items-center h-[28px] cursor-pointer select-none transition-colors ${isSelected ? 'bg-elevated' : 'hover:bg-surface'}`} style={{ paddingLeft: '20px', paddingRight: '8px' }}>
                <div className="mr-1 text-text-disabled hover:text-text-secondary cursor-pointer">{isExpanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}</div>
                <Table2 size={14} className="text-text-secondary mr-2 flex-shrink-0" />
                <span className="text-[12px] text-text-primary font-inter font-medium truncate">Coverage</span>
                <PanelTopOpen size={11} className="ml-auto text-text-disabled" />
                {summary && <span className="ml-2 text-[11px] text-text-disabled font-jetbrains">{summary}</span>}
            </div>
            {isExpanded && (
                <div style={{ paddingLeft: '40px', paddingRight: '8px' }}>
                    {families === null && !error && <div className="text-[11px] text-text-disabled py-1">Loading {wellName} coverage…</div>}
                    {error && <div className="text-[11px] text-text-disabled py-1">Coverage unavailable.</div>}
                    {families !== null && families.length === 0 && <div className="text-[11px] text-text-disabled py-1">No curves loaded.</div>}
                    {families !== null && families.map((fam) => (
                        <div key={fam.family} className="flex items-baseline h-[24px] text-[11px] font-jetbrains">
                            <span className="text-text-primary w-[110px] truncate">{fam.family}</span>
                            <span className="text-text-secondary ml-2">{fam.curves} curves</span>
                            <span className="text-text-disabled ml-2">{fam.pct_valid}% valid</span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default React.memo(CoverageNode);
