import { useMemo, useState } from 'react'
import type { PlotComponentProps, PlotPropertiesProps } from '../../../types'
import { useWorkflowStore } from '../../store'
import { runWorkflow } from '../runWorkflow'
import { QcCoveragePlot, qcPlotCurves } from './QcCoveragePlot'

export interface QcCoverageTabConfig {
  workflowId?: string;
  nodeId?: string;
  curves: ReturnType<typeof qcPlotCurves>;
  title: string;
}

const OUTLIER_METHODS = [
  { value: 'zscore', label: 'Z-score' },
  { value: 'mad', label: 'MAD (robust)' },
  { value: 'iqr', label: 'IQR fences' },
]

function tabConfig(config: unknown): QcCoverageTabConfig {
  if (!config || typeof config !== 'object') return { curves: [], title: 'QC Audit' };
  const record = config as Partial<QcCoverageTabConfig>;
  return {
    workflowId: typeof record.workflowId === 'string' ? record.workflowId : undefined,
    nodeId: typeof record.nodeId === 'string' ? record.nodeId : undefined,
    curves: Array.isArray(record.curves) ? record.curves : [],
    title: typeof record.title === 'string' && record.title ? record.title : 'QC Audit',
  };
}

/**
 * Full-tab QC audit coverage. When opened from a QC node (workflowId/nodeId
 * in config) it follows the node's live outputs, and the method switcher
 * re-runs the audit so flag changes are visible immediately.
 */
export function QcCoverageView({ config }: PlotComponentProps) {
  const tab = tabConfig(config);
  const node = useWorkflowStore((s) => (
    tab.workflowId ? s.getWorkflow(tab.workflowId)?.nodes.find((item) => item.id === tab.nodeId) : undefined
  ));
  const updateNodeConfig = useWorkflowStore((s) => s.updateNodeConfig);
  const [switching, setSwitching] = useState(false);
  const liveCurves = useMemo(
    () => (node ? qcPlotCurves(node.outputs) : []),
    [node],
  );
  const curves = tab.workflowId ? liveCurves : tab.curves;
  const nodeConfig = (node?.config ?? {}) as Record<string, unknown>;
  const method = typeof nodeConfig.outlierMethod === 'string' ? nodeConfig.outlierMethod : 'zscore';
  const error = typeof node?.error === 'string' ? node.error : null;

  const switchMethod = (next: string) => {
    if (!tab.workflowId || !tab.nodeId || next === method) return;
    setSwitching(true);
    updateNodeConfig(tab.workflowId, tab.nodeId, { ...nodeConfig, outlierMethod: next });
    void runWorkflow(tab.workflowId, tab.nodeId).finally(() => setSwitching(false));
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-base text-white">
      <div className="border-b border-borderColor px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold">{tab.title}</div>
            <div className="mt-1 text-xs text-text-secondary">
              {curves.length} curve{curves.length !== 1 ? 's' : ''} audited · gaps render as empty · white bands mark outliers
            </div>
          </div>
          {node && (
            <label className="flex items-center gap-2 text-[11px] text-slate-300">
              <span>Outlier method</span>
              <select
                value={method}
                disabled={switching}
                onChange={(event) => switchMethod(event.target.value)}
                aria-label="Outlier method"
                className="rounded-[6px] border border-elevated bg-base px-2 py-1 text-slate-200 disabled:opacity-60"
              >
                {OUTLIER_METHODS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
              {switching && <span className="animate-pulse text-slate-400">Re-auditing…</span>}
            </label>
          )}
        </div>
        {error && <p className="mt-1 text-[11px] text-red-400">{error}</p>}
      </div>
      <div className="custom-scrollbar min-h-0 flex-1 overflow-auto p-4">
        <div className="flex max-w-fit items-start gap-4">
          <QcCoveragePlot curves={curves} />
        </div>
      </div>
    </div>
  );
}

export function QcCoverageProperties({ config }: PlotPropertiesProps) {
  const tab = tabConfig(config);
  const flagged = tab.curves.reduce((sum, curve) => sum + curve.outlier_depths.length, 0);
  return (
    <div className="space-y-2 p-4">
      <p className="text-xs uppercase tracking-widest text-slate-500">{tab.title}</p>
      <p className="font-mono text-[11px] text-slate-300">
        {tab.curves.length} curves · {flagged} outlier{flagged !== 1 ? 's' : ''} flagged
      </p>
    </div>
  );
}
