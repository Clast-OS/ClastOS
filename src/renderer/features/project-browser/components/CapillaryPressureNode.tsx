// Dedicated capillary pressure visualizer entry for a well.
// Lazy-loaded on expand and invalidated by the project-browser refresh event.
import React, { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Droplets, PanelTopOpen } from 'lucide-react';
import { fetchBackendJson } from '../../../lib/backendClient';

interface CpWellDatasetSummary {
    dataset_id: string;
    name: string;
    measurement_type: string;
    sample_count: number;
}

interface CpWellSummaryResponse {
    well_id: string;
    datasets: CpWellDatasetSummary[];
}

interface Props {
    wellId: string;
    wellName: string;
    selectedNode: string | null;
    expandedNodes: Record<string, boolean>;
    onToggleNode: (id: string, e: React.MouseEvent) => void;
    onOpenCapillary: (wellId: string, wellName: string) => void;
}

const CapillaryPressureNode: React.FC<Props> = ({ wellId, wellName, selectedNode, expandedNodes, onToggleNode, onOpenCapillary }) => {
    const id = `capillary-${wellId}`;
    const isExpanded = expandedNodes[id];
    const isSelected = selectedNode === id;
    const [datasets, setDatasets] = useState<CpWellDatasetSummary[] | null>(null);
    const [error, setError] = useState(false);

    const load = useCallback(async () => {
        try {
            const data = await fetchBackendJson<CpWellSummaryResponse>(`/capillary/wells/${encodeURIComponent(wellId)}/summary`);
            setDatasets(data.datasets ?? []);
            setError(false);
        } catch {
            setError(true);
        }
    }, [wellId]);

    useEffect(() => {
        if (!isExpanded) return;
        setDatasets(null);
        void load();
    }, [isExpanded, load]);

    useEffect(() => {
        const invalidate = () => {
            if (expandedNodes[id]) void load();
            else setDatasets(null);
        };
        window.addEventListener('clastos:project-browser-refreshed', invalidate);
        return () => window.removeEventListener('clastos:project-browser-refreshed', invalidate);
    }, [id, expandedNodes, load]);

    const sampleCount = datasets === null ? 0 : datasets.reduce((acc, d) => acc + (d.sample_count ?? 0), 0);
    const summary = datasets === null ? '' : `${datasets.length} datasets · ${sampleCount} samples`;
    return (
        <div>
            <div title="Open capillary pressure visualizer" onClick={(e) => { onOpenCapillary(wellId, wellName); onToggleNode(id, e); }} className={`flex items-center h-[28px] cursor-pointer select-none transition-colors ${isSelected ? 'bg-elevated' : 'hover:bg-surface'}`} style={{ paddingLeft: '20px', paddingRight: '8px' }}>
                <div className="mr-1 text-text-disabled hover:text-text-secondary cursor-pointer">{isExpanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}</div>
                <Droplets size={14} className="text-text-secondary mr-2 flex-shrink-0" />
                <span className="text-[12px] text-text-primary font-inter font-medium truncate">Capillary Pressure</span>
                <PanelTopOpen size={11} className="ml-auto text-text-disabled" />
                {summary && <span className="ml-2 text-[11px] text-text-disabled font-jetbrains">{summary}</span>}
            </div>
            {isExpanded && (
                <div style={{ paddingLeft: '40px', paddingRight: '8px' }}>
                    {datasets === null && !error && <div className="text-[11px] text-text-disabled py-1">Loading {wellName} capillary pressure…</div>}
                    {error && <div className="text-[11px] text-text-disabled py-1">Capillary pressure data unavailable.</div>}
                    {datasets !== null && datasets.length === 0 && <div className="text-[11px] text-text-disabled py-1">No capillary pressure data.</div>}
                    {datasets !== null && datasets.map((d) => (
                        <div key={d.dataset_id} className="flex items-baseline h-[24px] text-[11px] font-jetbrains">
                            <span className="text-text-primary w-[140px] truncate">{d.name}</span>
                            <span className="text-text-secondary ml-2">{d.measurement_type}</span>
                            <span className="text-text-disabled ml-2">{d.sample_count} samples</span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default React.memo(CapillaryPressureNode);
