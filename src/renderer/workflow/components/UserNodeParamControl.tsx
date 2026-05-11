import type { UserNodeParam } from '../../features/user-nodes/types'
import { userNodeOptionLabel } from './userNodeEndpointConfig'

interface Props {
  param: UserNodeParam
  value: unknown
  onChange: (value: string | number | boolean | null, autoRunMode: 'debounced' | 'immediate') => void
}

const cls = 'w-full rounded-[6px] border border-elevated bg-base px-2 py-1.5 text-[13px] font-medium text-slate-200'

export function UserNodeParamControl({ param, value, onChange }: Props) {
  const label = param.unit ? `${param.label} (${param.unit})` : param.label
  return (
    <label className="space-y-1 text-[11px] font-medium uppercase text-slate-300">
      <span>{label}</span>
      {param.type === 'boolean' ? (
        <input type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked, 'immediate')} />
      ) : param.type === 'select' ? (
        <select className={cls} value={String(value ?? '')} onChange={(event) => onChange(event.target.value, 'immediate')}>
          {param.options.map((option) => <option key={option} value={option}>{userNodeOptionLabel(option)}</option>)}
        </select>
      ) : (
        <input
          className={cls}
          type={param.type === 'number' ? 'number' : 'text'}
          step={param.type === 'number' ? 'any' : undefined}
          min={param.min == null ? undefined : Number(param.min)}
          max={param.max == null ? undefined : Number(param.max)}
          value={value == null ? '' : String(value)}
          onChange={(event) => onChange(param.type === 'number' ? numberValue(event.target.value) : event.target.value, 'debounced')}
        />
      )}
    </label>
  )
}

function numberValue(value: string) {
  if (value === '') return null
  const next = Number(value)
  return Number.isFinite(next) ? next : null
}
