import type { OracleUniverse, ScopeReadiness, ScopeRequirement, ScopeSelection } from '../contracts/scopeV1';
import { EntityPanel } from './EntityPanel';
import { IntervalSelector } from './IntervalSelector';
import { ReadinessCard } from './ReadinessCard';
import { RequirementStrip } from './RequirementStrip';
import { StatsBar } from './StatsBar';

interface PanelRow { id: string; name: string; satisfies: boolean; meta?: string }

interface Props {
  handleRestore: () => void;
  handleRequirementChange: (value: ScopeRequirement | null) => void;
  handleAddRequirement: (value: ScopeRequirement) => void;
  handleRemoveRequirement: (index: number) => void;
  handleSelectionChange: (value: ScopeSelection) => void;
  isConnected: boolean;
  isPassing: boolean;
  matchingCurveNames: string[];
  matchingDatasetNames: string[];
  matchingWellIds: string[];
  onPass: () => Promise<void>;
  readiness: ScopeReadiness;
  requirement: ScopeRequirement | null;
  requirements: ScopeRequirement[];
  selection: ScopeSelection;
  targetNodeLabel: string | null;
  universe: OracleUniverse | null;
  visibleCurveGroups: PanelRow[];
  visibleDatasetGroups: PanelRow[];
  visibleWells: PanelRow[];
  wellNamesMap: Record<string, string>;
}

function toggle(items: string[], value: string) {
  return items.includes(value) ? items.filter((item) => item !== value) : [...items, value];
}

export function ScopeOraclePanelView(props: Props) {
  return <div className="flex flex-col gap-4 overflow-x-hidden overflow-y-auto p-1">
    <div className="flex flex-col gap-2">
      <p className="sticky top-0 z-10 bg-slate-900/95 px-1 py-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">Scope Oracle</p>
      <RequirementStrip requirement={props.requirement} requirements={props.requirements} isConnected={props.isConnected} onClear={() => props.handleRequirementChange(null)} onRestore={props.handleRestore} onAddRequirement={props.handleAddRequirement} onRemoveRequirement={props.handleRemoveRequirement} />
    </div>
    <StatsBar stats={props.universe?.stats || null} />
    <div className="flex flex-col gap-3 pb-2">
      <EntityPanel label="Curves" defaultShowAll rows={props.visibleCurveGroups} selected={props.selection.curve_name_filter} onToggle={(value) => props.handleSelectionChange({ ...props.selection, curve_name_filter: toggle(props.selection.curve_name_filter, value) })} onSelectAll={(value) => props.handleSelectionChange({ ...props.selection, curve_name_filter: value })} onClearAll={() => props.handleSelectionChange({ ...props.selection, curve_name_filter: [] })} matchingIds={props.matchingCurveNames} />
      <EntityPanel label="Datasets" defaultShowAll rows={props.visibleDatasetGroups} selected={props.selection.dataset_name_filter} onToggle={(value) => props.handleSelectionChange({ ...props.selection, dataset_name_filter: toggle(props.selection.dataset_name_filter, value) })} onSelectAll={(value) => props.handleSelectionChange({ ...props.selection, dataset_name_filter: value })} onClearAll={() => props.handleSelectionChange({ ...props.selection, dataset_name_filter: [] })} matchingIds={props.matchingDatasetNames} />
      <EntityPanel label="Wells" defaultShowAll rows={props.visibleWells} selected={props.selection.well_ids} onToggle={(value) => props.handleSelectionChange({ ...props.selection, well_ids: toggle(props.selection.well_ids, value) })} onSelectAll={(value) => props.handleSelectionChange({ ...props.selection, well_ids: value })} onClearAll={() => props.handleSelectionChange({ ...props.selection, well_ids: [] })} matchingIds={props.matchingWellIds} />
      <IntervalSelector selection={props.selection.interval} zones={props.universe?.zones || []} onUpdate={(patch) => props.handleSelectionChange({ ...props.selection, interval: { ...props.selection.interval, ...patch } })} wellNames={props.wellNamesMap} selectedWellIds={props.selection.well_ids} />
    </div>
    <ReadinessCard readiness={props.readiness} onPass={props.onPass} isPassing={props.isPassing} targetLabel={props.targetNodeLabel} />
  </div>;
}
