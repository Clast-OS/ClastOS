import type { UserNodeParam } from '../../features/user-nodes/types'
import { userNodeOptionLabel } from './userNodeEndpointConfig'

interface Props {
  param: UserNodeParam
  value: unknown
  onChange: (value: string | number | boolean | null, mode: 'debounced' | 'immediate') => void
}

const cls = 'w-full rounded-[6px] border border-elevated bg-base px-2 py-1.5 text-[13px] font-medium text-slate-200'

export function UserNodeScopeCell({ param, value, onChange }: Props) {
  if (param.type === 'boolean') return <input type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked, 'immediate')} />
  if (param.type === 'select') {
    return <select className={cls} value={String(value ?? '')} onChange={(event) => onChange(event.target.value, 'immediate')}>
      {param.options.map((option) => <option key={option} value={option}>{userNodeOptionLabel(option)}</option>)}
    </select>
  }
  return <input
    className={cls}
    type={param.type === 'number' ? 'number' : 'text'}
    step={param.type === 'number' ? 'any' : undefined}
    min={param.min == null ? undefined : Number(param.min)}
    max={param.max == null ? undefined : Number(param.max)}
    value={value == null ? '' : String(value)}
    onChange={(event) => onChange(param.type === 'number' ? numberValue(event.target.value) : event.target.value, 'debounced')}
  />
}

function numberValue(value: string) {
  if (value === '') return null
  const next = Number(value)
  return Number.isFinite(next) ? next : null
}
