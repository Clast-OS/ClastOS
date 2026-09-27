import React, { useCallback } from 'react';
import { Plus } from 'lucide-react';
import type { IntentSpec, IntentTarget, IntentVocabulary } from './types';
import TargetEditor, { FIELD, LABEL } from './TargetEditor';

interface Props {
  draft: IntentSpec
  vocabulary: IntentVocabulary | null
  onChange: (next: IntentSpec) => void
}

/** Build a labelled field from a single onChange, so the form stays declarative. */
function field(
  label: string,
  value: string | number | null,
  onChange: (raw: string) => void,
  options: { mono?: boolean; placeholder?: string; type?: string; min?: number; max?: number } = {},
) {
  return (
    <label className="block">
      <span className={LABEL}>{label}</span>
      <input
        className={options.mono ? `${FIELD} font-jetbrains` : FIELD}
        type={options.type ?? 'text'}
        min={options.min}
        max={options.max}
        value={value ?? ''}
        placeholder={options.placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

/**
 * Editable intent form.
 *
 * Every change re-emits the whole spec so the panel can save it as one JSON
 * document. There is no apply button: the plan preview beside this form
 * recompiles as soon as the intent is saved, which is the confirmation step.
 */
const IntentEditor: React.FC<Props> = ({ draft, vocabulary, onChange }) => {
  const patch = useCallback(
    (partial: Partial<IntentSpec>) => onChange({ ...draft, ...partial }),
    [draft, onChange],
  );
  const patchSources = useCallback(
    (partial: Partial<IntentSpec['sources']>) => patch({ sources: { ...draft.sources, ...partial } }),
    [draft.sources, patch],
  );
  const patchConstraints = useCallback(
    (partial: Partial<IntentSpec['constraints']>) =>
      patch({ constraints: { ...draft.constraints, ...partial } }),
    [draft.constraints, patch],
  );
  const list = (raw: string) =>
    raw.split(',').map((item) => item.trim().toLowerCase()).filter(Boolean);
  const numberOrNull = (raw: string) => (raw === '' ? null : Number(raw));

  const setTarget = useCallback(
    (index: number, partial: Partial<IntentTarget>) =>
      patch({ targets: draft.targets.map((target, i) => (i === index ? { ...target, ...partial } : target)) }),
    [draft.targets, patch],
  );
  const toggleCode = useCallback(
    (index: number, code: string) => {
      const target = draft.targets[index];
      const codes = target.codes.includes(code)
        ? target.codes.filter((item) => item !== code)
        : [...target.codes, code];
      setTarget(index, { codes });
    },
    [draft.targets, setTarget],
  );
  const removeTarget = useCallback(
    (index: number) => patch({ targets: draft.targets.filter((_, i) => i !== index) }),
    [draft.targets, patch],
  );
  const addTarget = useCallback(
    () => patch({ targets: [...draft.targets, { kind: 'measurement', codes: [], match: 'any', label: '' }] }),
    [draft.targets, patch],
  );

  return (
    <div className="space-y-3 p-2">
      <div className="grid grid-cols-2 gap-2">
        {field('Name', draft.name, (v) => patch({ name: v }), { placeholder: 'Load the porosity suite' })}
        {field('Id', draft.id, (v) => patch({ id: v.toLowerCase().replace(/[^a-z0-9._-]/g, '-') }), {
          mono: true,
          placeholder: 'load-porosity-suite',
        })}
      </div>

      {field('Archive folder', draft.sources.root, (v) => patchSources({ root: v }), {
        mono: true,
        placeholder: '/Volumes/archive/Volve',
      })}

      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className={LABEL}>Action</span>
          <select
            className={FIELD}
            value={draft.action}
            onChange={(e) => patch({ action: e.target.value as IntentSpec['action'] })}
          >
            {(vocabulary?.actions ?? []).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={LABEL}>When a well is incomplete</span>
          <select
            className={FIELD}
            value={draft.on_shortfall}
            onChange={(e) => patch({ on_shortfall: e.target.value as IntentSpec['on_shortfall'] })}
          >
            <option value="partial_load">Load it, list the gap</option>
            <option value="exclude">Leave it out</option>
          </select>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {field('Formats to include', draft.sources.extensions.join(', '), (v) =>
          patchSources({ extensions: list(v) }), { mono: true, placeholder: 'las' })}
        {field('Formats to skip', draft.sources.exclude_extensions.join(', '), (v) =>
          patchSources({ exclude_extensions: list(v) }), { mono: true, placeholder: 'dlis, lis' })}
      </div>

      <div className="grid grid-cols-3 gap-2">
        {field('Min % valid', draft.constraints.min_valid_pct, (v) =>
          patchConstraints({ min_valid_pct: numberOrNull(v) }), { mono: true, type: 'number', min: 0, max: 100 })}
        {field('Depth from', draft.constraints.depth_from, (v) =>
          patchConstraints({ depth_from: numberOrNull(v) }), { mono: true, type: 'number' })}
        {field('Depth to', draft.constraints.depth_to, (v) =>
          patchConstraints({ depth_to: numberOrNull(v) }), { mono: true, type: 'number' })}
      </div>

      {draft.targets.map((target, index) => (
        <TargetEditor
          key={index}
          target={target}
          index={index}
          vocabulary={vocabulary}
          canRemove={draft.targets.length > 1}
          onChange={setTarget}
          onToggleCode={toggleCode}
          onRemove={removeTarget}
        />
      ))}

      <button
        type="button"
        onClick={addTarget}
        className="flex h-[24px] w-full items-center justify-center gap-1 rounded-[6px] border border-elevated text-[10px] text-text-secondary hover:bg-surface"
      >
        <Plus size={11} /> Add another thing to look for
      </button>
    </div>
  );
};

export default React.memo(IntentEditor);
