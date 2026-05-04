import { Plus, Trash2 } from 'lucide-react'
import type { UserNodeInput, UserNodeOutput } from './types'
import { emptyInput, emptyOutput, ioTypes, joinList, mapAt, splitList } from './userNodeContractArrays'

const fieldClass = 'h-9 min-w-0 rounded-[6px] border border-borderColor bg-base px-2 text-[13px] text-white'
const checkboxClass = 'flex h-9 items-center justify-center gap-1.5 rounded-[6px] border border-borderColor px-2 text-[11px] text-text-primary'
const inputRowClass = 'grid grid-cols-[120px_180px_128px_minmax(0,1fr)_minmax(0,1fr)_72px_36px] items-center gap-1.5 rounded-[6px] border border-borderColor p-1.5'
const outputRowClass = 'grid grid-cols-[120px_180px_128px_120px_minmax(0,1fr)_36px] items-center gap-1.5 rounded-[6px] border border-borderColor p-1.5'

interface Props {
  kind: 'inputs' | 'outputs'
  rows: UserNodeInput[] | UserNodeOutput[]
  onChange: (rows: UserNodeInput[] | UserNodeOutput[]) => void
}

const isInputKind = (kind: Props['kind']) => kind === 'inputs'

export function UserNodeIoRows({ kind, rows, onChange }: Props) {
  const add = () => onChange([...rows, kind === 'inputs' ? emptyInput() : emptyOutput()])
  const remove = (index: number) => onChange(rows.filter((_, idx) => idx !== index))
  const update = (index: number, patch: Partial<UserNodeInput | UserNodeOutput>) =>
    onChange(mapAt(rows as (UserNodeInput | UserNodeOutput)[], index, patch) as UserNodeInput[] | UserNodeOutput[])
  const updateReq = (index: number, key: keyof UserNodeInput['requirements'], value: string) => {
    if (!isInputKind(kind)) return
    const inputs = rows as UserNodeInput[]
    const current = inputs[index]
    update(index, { requirements: { ...current.requirements, [key]: splitList(value) } })
  }
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-white">{kind === 'inputs' ? 'Inputs' : 'Outputs'}</h3>
        <button type="button" onClick={add} title={`Add ${kind}`} className="rounded-[6px] border border-borderColor p-1.5 text-text-secondary hover:bg-elevated"><Plus className="h-4 w-4" /></button>
      </div>
      {rows.map((row, index) => (
        <div key={index}>
          <div className={isInputKind(kind) ? inputRowClass : outputRowClass}>
            <input aria-label={`${kind} id`} value={row.id} onChange={(event) => update(index, { id: event.target.value })} placeholder="id" className={fieldClass} />
            <input aria-label={`${kind} label`} value={row.label} onChange={(event) => update(index, { label: event.target.value })} placeholder="label" className={fieldClass} />
            <select aria-label={`${kind} type`} value={row.type} onChange={(event) => update(index, { type: event.target.value as UserNodeInput['type'] })} className={fieldClass}>
              {ioTypes.map((type) => <option key={type} value={type}>{type}</option>)}
            </select>
            {isInputKind(kind) ? (
              <>
                <input aria-label="Measurements" value={joinList((rows as UserNodeInput[])[index].requirements.measurements)} onChange={(event) => updateReq(index, 'measurements', event.target.value)} placeholder="measurements" className={fieldClass} />
                <input aria-label="Curve names" value={joinList((rows as UserNodeInput[])[index].requirements.curve_names)} onChange={(event) => updateReq(index, 'curve_names', event.target.value)} placeholder="curve names" className={fieldClass} />
                <label className={checkboxClass}><input type="checkbox" checked={(rows as UserNodeInput[])[index].required} onChange={(event) => update(index, { required: event.target.checked })} />Req</label>
              </>
            ) : (
              <>
                <input aria-label="Unit" value={(row as UserNodeOutput).unit ?? ''} onChange={(event) => update(index, { unit: event.target.value })} placeholder="unit" className={fieldClass} />
                <input aria-label="Measurement" value={(row as UserNodeOutput).measurement ?? ''} onChange={(event) => update(index, { measurement: event.target.value })} placeholder="measurement" className={fieldClass} />
              </>
            )}
            <button type="button" onClick={() => remove(index)} title={`Remove ${kind}`} className="flex h-9 items-center justify-center rounded-[6px] border border-borderColor text-text-secondary hover:bg-elevated"><Trash2 className="h-4 w-4" /></button>
          </div>
        </div>
      ))}
    </div>
  )
}
