import type { ChangeEvent } from 'react'
import type { WorkflowConfigField } from '../editor/types'

interface Props {
  field: WorkflowConfigField
  value: unknown
  onChange: (value: string | number | boolean | null) => void
}

export function WorkflowNodeConfigField({ field, value, onChange }: Props) {
  const shared = 'w-full rounded-[6px] border border-elevated bg-base px-2 py-1 text-xs text-slate-200'
  const handleText = (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => onChange(event.target.value)
  const handleNumber = (event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value === '' ? null : Number(event.target.value))

  return (
    <label className="space-y-1">
      <span className="text-xs uppercase tracking-widest text-slate-500">{field.label}</span>
      {field.type === 'toggle' ? (
        <input type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} />
      ) : field.type === 'select' ? (
        <select className={shared} value={String(value ?? '')} onChange={handleText}>
          {field.options?.map((option) => option.disabled
            ? <option key={option.value} value={option.value} disabled>{option.label}</option>
            : <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      ) : (
        <input
          type={field.type === 'number' ? 'number' : 'text'}
          className={shared}
          value={value == null ? '' : String(value)}
          placeholder={field.placeholder ?? undefined}
          onChange={field.type === 'number' ? handleNumber : handleText}
        />
      )}
      {field.helpText && <p className="text-[11px] text-slate-600">{field.helpText}</p>}
    </label>
  )
}
