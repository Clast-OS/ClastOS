import { Plus, Trash2 } from 'lucide-react'
import type { UserNodeInput, UserNodeParam } from './types'
import { emptyParam, joinList, mapAt, paramTypes, splitList } from './userNodeContractArrays'

const fieldClass = 'h-9 min-w-0 rounded-[6px] border border-borderColor bg-base px-2 text-[13px] text-white'
const endpointClass = 'h-9 min-w-0 rounded-[6px] border border-borderColor bg-base px-2 text-[12px] text-white'
const rowClass = 'grid grid-cols-[112px_164px_104px_88px_64px_64px_64px_minmax(0,1fr)_168px_36px] items-center gap-1.5 rounded-[6px] border border-borderColor p-1.5'

interface Props {
  rows: UserNodeParam[]
  inputs: UserNodeInput[]
  onChange: (rows: UserNodeParam[]) => void
}

const asNumber = (value: string) => {
  if (value === '') return null
  if (/^-?\d+\.$/.test(value)) return value
  const next = Number(value)
  return Number.isFinite(next) ? next : value
}
const valueText = (value: string | number | boolean | null | undefined) =>
  value == null || (typeof value === 'number' && !Number.isFinite(value)) ? '' : String(value)

const asDefault = (row: UserNodeParam, value: string): string | number | boolean | null => {
  if (value === '') return null
  if (row.type === 'number') return asNumber(value)
  if (row.type === 'boolean') return value === 'true'
  return value
}

export function UserNodeParamRows({ rows, inputs, onChange }: Props) {
  const add = () => onChange([...rows, emptyParam()])
  const remove = (index: number) => onChange(rows.filter((_, idx) => idx !== index))
  const update = (index: number, patch: Partial<UserNodeParam>) => onChange(mapAt(rows, index, patch))
  const curveInputs = inputs.filter((input) => input.type === 'Curve')
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-white">Parameters</h3>
        <button type="button" onClick={add} title="Add parameter" className="rounded-[6px] border border-borderColor p-1.5 text-text-secondary hover:bg-elevated"><Plus className="h-4 w-4" /></button>
      </div>
      {rows.map((row, index) => (
        <div key={index}>
          <div className={rowClass}>
            <input aria-label="Parameter id" value={row.id} onChange={(event) => update(index, { id: event.target.value })} placeholder="id" className={fieldClass} />
            <input aria-label="Parameter label" value={row.label} onChange={(event) => update(index, { label: event.target.value })} placeholder="label" className={fieldClass} />
            <select aria-label="Parameter type" value={row.type} onChange={(event) => {
              const type = event.target.value as UserNodeParam['type']
              update(index, { type, default: null, endpoint: type === 'number' ? row.endpoint : null })
            }} className={fieldClass}>
              {paramTypes.map((type) => <option key={type} value={type}>{type}</option>)}
            </select>
            <input aria-label="Default" inputMode={row.type === 'number' ? 'decimal' : undefined} value={valueText(row.default)} onChange={(event) => update(index, { default: asDefault(row, event.target.value) })} placeholder="default" className={fieldClass} />
            <input aria-label="Unit" value={row.unit ?? ''} onChange={(event) => update(index, { unit: event.target.value })} placeholder="unit" className={fieldClass} />
            <input aria-label="Minimum" inputMode="decimal" value={valueText(row.min)} onChange={(event) => update(index, { min: asNumber(event.target.value) })} placeholder="min" className={fieldClass} />
            <input aria-label="Maximum" inputMode="decimal" value={valueText(row.max)} onChange={(event) => update(index, { max: asNumber(event.target.value) })} placeholder="max" className={fieldClass} />
            <input aria-label="Options" value={joinList(row.options)} onChange={(event) => update(index, { options: splitList(event.target.value) })} placeholder="options" className={fieldClass} />
            <select aria-label="Endpoint link" value={endpointValue(row, curveInputs)} disabled={row.type !== 'number'} onChange={(event) => update(index, endpointPatch(row, event.target.value, curveInputs))} className={endpointClass}>
              <option value="">not endpoint</option>
              {curveInputs.map((input) => <option key={input.id} value={`input:${input.id}`}>{input.label || input.id}</option>)}
            </select>
            <button type="button" onClick={() => remove(index)} title="Remove parameter" className="flex h-9 items-center justify-center rounded-[6px] border border-borderColor text-text-secondary hover:bg-elevated"><Trash2 className="h-4 w-4" /></button>
          </div>
        </div>
      ))}
    </div>
  )
}

function endpointValue(row: UserNodeParam, curveInputs: UserNodeInput[]) {
  if (!row.endpoint) return ''
  return row.scope ?? (curveInputs[0] ? `input:${curveInputs[0].id}` : '')
}

function endpointPatch(row: UserNodeParam, value: string, curveInputs: UserNodeInput[]): Partial<UserNodeParam> {
  if (!value) return { endpoint: null, scope: null }
  const fallbackScope = curveInputs[0] ? `input:${curveInputs[0].id}` : null
  return { endpoint: inferEndpoint(row), scope: value || fallbackScope }
}

function inferEndpoint(row: UserNodeParam) {
  if (row.endpoint === 'min' || row.endpoint === 'max') return row.endpoint
  const text = `${row.id} ${row.label}`.toLowerCase()
  if (/(max|shale|high|upper|top)/.test(text)) return 'max'
  return 'min'
}
