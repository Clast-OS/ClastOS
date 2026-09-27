import React, { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, FileText, Info, Layers } from 'lucide-react';
import type { IntentPlan } from './types';

const ACTION_LABEL: Record<string, string> = {
  report: 'Report only',
  stage: 'Stage evidence',
  load: 'Prepare a load',
};

interface SectionProps {
  title: string
  count: number
  children: React.ReactNode
  defaultOpen?: boolean
}

function Section({ title, count, children, defaultOpen = false }: SectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-elevated last:border-b-0">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex h-[28px] w-full items-center gap-1 px-2 text-left hover:bg-surface"
      >
        {open ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
        <span className="text-[10px] font-semibold uppercase tracking-widest text-text-muted">{title}</span>
        <span className="ml-auto font-jetbrains text-[10px] text-text-muted">{count}</span>
      </button>
      {open && <div className="px-2 pb-2">{children}</div>}
    </div>
  );
}

interface Props {
  plan: IntentPlan
}

const IntentPlanView: React.FC<Props> = ({ plan }) => {
  const { summary } = plan;
  return (
    <div className="flex flex-col">
      <div className="border-b border-elevated px-2 py-2">
        <div className="flex items-center gap-1 text-[11px] text-text-secondary">
          <Layers size={12} className="text-text-muted" />
          <span className="font-medium text-text-primary">{ACTION_LABEL[summary.action] ?? summary.action}</span>
        </div>
        <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 font-jetbrains text-[10px] text-text-muted">
          <span>wells matched</span>
          <span className="text-right text-text-primary">{summary.wells_matched}</span>
          <span>measurements</span>
          <span className="text-right text-text-primary">{summary.measurements_matched}</span>
          <span>log families</span>
          <span className="text-right text-text-primary">{summary.log_families_matched}</span>
          <span>files</span>
          <span className="text-right text-text-primary">{summary.files_selected}</span>
          <span>curves</span>
          <span className="text-right text-text-primary">{summary.curves_selected}</span>
        </div>
        {!summary.writes_to_project && (
          <div className="mt-1 text-[10px] text-text-muted">Nothing will be written to the project.</div>
        )}
      </div>

      {plan.blockers.length > 0 && (
        <div className="border-b border-elevated px-2 py-2">
          {plan.blockers.map((blocker) => (
            <div key={blocker} className="flex gap-1 text-[10px] text-amber-400">
              <AlertTriangle size={11} className="mt-px shrink-0" />
              <span>{blocker}</span>
            </div>
          ))}
        </div>
      )}

      {plan.notes.length > 0 && (
        <div className="border-b border-elevated px-2 py-2">
          {plan.notes.map((note) => (
            <div key={note} className="flex gap-1 text-[10px] text-text-muted">
              <Info size={11} className="mt-px shrink-0" />
              <span>{note}</span>
            </div>
          ))}
        </div>
      )}

      {plan.shortfalls.length > 0 && (
        <Section title="Missing from matched wells" count={plan.shortfalls.length} defaultOpen>
          {plan.shortfalls.map((row) => (
            <div key={row.well} className="mb-1 text-[10px] leading-tight">
              <span className="font-jetbrains text-text-primary">{row.well}</span>
              <div className="text-text-muted">{row.missing.join(', ')}</div>
            </div>
          ))}
        </Section>
      )}

      {plan.wells.length > 0 && (
        <Section title="Wells" count={plan.wells.length} defaultOpen>
          {plan.wells.map((well) => (
            <div key={well.well} className="mb-1">
              <div className="truncate text-[11px] text-text-primary">{well.well}</div>
              <div className="truncate text-[9px] text-text-muted">
                {well.measurements.length} measurement{well.measurements.length === 1 ? '' : 's'}
                {well.special_logs.length > 0 && ` · ${well.special_logs.join(', ')}`}
                {well.depth.unit && ` · ${well.depth.from ?? '?'}–${well.depth.to ?? '?'} ${well.depth.unit}`}
              </div>
            </div>
          ))}
        </Section>
      )}

      {plan.log_families.length > 0 && (
        <Section title="Log family matches" count={plan.log_families.length}>
          {plan.log_families.map((row, index) => (
            <div key={`${row.well}-${row.log_family}-${index}`} className="mb-1 text-[10px] leading-tight">
              <span className="font-jetbrains text-text-primary">{row.well}</span>
              <span className="text-text-secondary"> · {row.log_family}</span>
              <div className="truncate text-text-muted">{row.evidence.join(', ') || 'tool name match'}</div>
            </div>
          ))}
        </Section>
      )}

      {plan.evidence.length > 0 && (
        <Section title="Document evidence" count={plan.evidence.length}>
          {plan.evidence.map((row, index) => (
            <div key={`${row.path}-${index}`} className="mb-1 flex gap-1 text-[10px] leading-tight">
              <FileText size={11} className="mt-px shrink-0 text-text-muted" />
              <div className="min-w-0">
                <div className="truncate text-text-primary">{row.path}</div>
                <div className="truncate text-text-muted">{row.topics.join(', ')}</div>
              </div>
            </div>
          ))}
        </Section>
      )}

      {plan.unresolved_mnemonics.length > 0 && (
        <Section title="Unresolved mnemonics" count={plan.unresolved_mnemonics.length}>
          {plan.unresolved_mnemonics.map((row, index) => (
            <div key={`${row.well}-${row.mnemonic}-${index}`} className="truncate font-jetbrains text-[10px] text-text-muted">
              {row.well} · {row.mnemonic}
            </div>
          ))}
        </Section>
      )}

      {plan.exceptions.length > 0 && (
        <Section title="Excluded wells" count={plan.exceptions.length} defaultOpen>
          {plan.exceptions.map((row) => (
            <div key={row.well} className="mb-1 text-[10px] leading-tight">
              <span className="font-jetbrains text-text-primary">{row.well}</span>
              <div className="text-text-muted">{row.reason}</div>
            </div>
          ))}
        </Section>
      )}

      {plan.wells.length === 0 && plan.blockers.length === 0 && (
        <div className="px-2 py-3 text-[10px] italic text-text-disabled">
          Nothing in the inventory matches this intent yet.
        </div>
      )}
    </div>
  );
};

export default React.memo(IntentPlanView);
