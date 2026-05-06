import type { UserNodeParam } from '../../features/user-nodes/types'
import { groupedParams } from './userNodePropertiesModel'
import { UserNodeParamControl } from './UserNodeParamControl'

interface Props {
  groups: ReturnType<typeof groupedParams>
  params: Record<string, unknown>
  onChange: (id: string, value: unknown) => void
  empty?: string
}

export function UserNodeParamGroups({ groups, params, onChange, empty }: Props) {
  if (groups.size === 0) return empty ? <p className="text-xs text-slate-500">{empty}</p> : null
  return <>{Array.from(groups, ([label, items]) => <ParamGroup key={label} label={label} items={items} params={params} onChange={onChange} />)}</>
}

function ParamGroup({ label, items, params, onChange }: { label: string; items: UserNodeParam[]; params: Record<string, unknown>; onChange: Props['onChange'] }) {
  return (
    <div className="space-y-3">
      <p className="text-xs uppercase tracking-[0.24em] text-slate-500">{label}</p>
      <div className="grid grid-cols-2 gap-3">
        {items.map((param) => <UserNodeParamControl key={param.id} param={param} value={params[param.id] ?? param.default ?? null} onChange={(value) => onChange(param.id, value)} />)}
      </div>
    </div>
  )
}
