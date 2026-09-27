import React, { useCallback } from 'react';
import { X } from 'lucide-react';
import type { IntentTarget, IntentTargetKind, IntentVocabulary } from './types';

export const FIELD =
  'w-full rounded-[6px] border border-elevated bg-surface px-1.5 py-1 text-[11px] text-text-primary outline-none focus:border-accentColor';
export const LABEL = 'text-[9px] uppercase tracking-widest text-text-muted';

const KIND_LABEL: Record<IntentTargetKind, string> = {
  measurement: 'Measurements',
  log_family: 'Log families',
  evidence_topic: 'Document topics',
};

export interface CodeOption {
  code: string
  label: string
  note: string | null
}

/**
 * Picker options for a target axis.
 *
 * Measurements come from the live catalogue, and the note says whether this
 * archive actually holds each one — so asking for something absent is visible
 * before saving rather than after loading.
 */
export function codeOptionsFor(kind: IntentTargetKind, vocabulary: IntentVocabulary | null): CodeOption[] {
  if (!vocabulary) return []
  if (kind === 'log_family') {
    return vocabulary.log_families.map((row) => ({ code: row.id, label: row.label, note: null }))
  }
  if (kind === 'evidence_topic') {
    return vocabulary.evidence_topics.map((row) => ({ code: row.value, label: row.label, note: null }))
  }
  const held = new Map(vocabulary.archive_measurements.map((row) => [row.code, row.wells ?? 0]))
  return vocabulary.curated_measurements.map((row) => ({
    code: row.code,
    label: row.label,
    note: held.has(row.code) ? `${held.get(row.code)} well(s)` : 'not in this archive',
  }))
}

interface Props {
  target: IntentTarget
  index: number
  vocabulary: IntentVocabulary | null
  canRemove: boolean
  onChange: (index: number, partial: Partial<IntentTarget>) => void
  onToggleCode: (index: number, code: string) => void
  onRemove: (index: number) => void
}

const TargetEditor: React.FC<Props> = ({ target, index, vocabulary, canRemove, onChange, onToggleCode, onRemove }) => {
  const options = codeOptionsFor(target.kind, vocabulary);
  const selectedCount = target.codes.length;
  const handleKind = useCallback(
    (kind: IntentTargetKind) => onChange(index, { kind, codes: [], label: '' }),
    [index, onChange],
  );

  return (
    <div className="rounded-[6px] border border-elevated p-2">
      <div className="mb-1 flex items-center gap-1">
        <select
          aria-label="Target kind"
          className={`${FIELD} flex-1`}
          value={target.kind}
          onChange={(e) => handleKind(e.target.value as IntentTargetKind)}
        >
          {Object.entries(KIND_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Match mode"
          className={`${FIELD} w-[104px]`}
          value={target.match}
          onChange={(e) => onChange(index, { match: e.target.value as IntentTarget['match'] })}
        >
          {(vocabulary?.match_modes ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.value === 'all' ? 'Need all' : 'Need any'}
            </option>
          ))}
        </select>
        {canRemove && (
          <button
            type="button"
            title="Remove this target"
            onClick={() => onRemove(index)}
            className="text-text-muted hover:text-text-primary"
          >
            <X size={12} />
          </button>
        )}
      </div>
      <div className="max-h-[132px] overflow-y-auto custom-scrollbar">
        {options.length === 0 && (
          <div className="py-1 text-[10px] italic text-text-disabled">No options available.</div>
        )}
        {options.map((option) => {
          const selected = target.codes.includes(option.code)
          return (
            <button
              key={option.code}
              type="button"
              aria-pressed={selected}
              onClick={() => onToggleCode(index, option.code)}
              className={`flex h-[22px] w-full items-center gap-1 rounded-[6px] px-1 text-left text-[10px] ${
                selected ? 'bg-elevated text-text-primary' : 'text-text-secondary hover:bg-surface'
              }`}
            >
              <span
                className={`h-[8px] w-[8px] shrink-0 rounded-[2px] border ${
                  selected ? 'border-accentColor bg-accentColor' : 'border-elevated'
                }`}
              />
              <span className="truncate">{option.label}</span>
              {option.note && (
                <span className="ml-auto shrink-0 font-jetbrains text-[9px] text-text-muted">{option.note}</span>
              )}
            </button>
          )
        })}
      </div>
      {selectedCount > 0 && (
        <div className="mt-1 truncate text-[9px] text-text-muted">{selectedCount} selected</div>
      )}
    </div>
  );
};

export default React.memo(TargetEditor);
