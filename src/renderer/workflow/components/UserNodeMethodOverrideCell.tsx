import { useState } from 'react'
import type { UserNodeMethod } from '../../features/user-nodes/types'
import type { VshaleRowOverride } from './vshaleConfig'
import { VshaleInlineMenu } from './VshaleInlineMenu'

interface Props { rowKey: string; method: string; methods: UserNodeMethod[]; rowOverride?: VshaleRowOverride; onChange: (key: string, patch: VshaleRowOverride) => void; onPropagate: (key: string, patch: VshaleRowOverride, direction: 'up' | 'down') => void }

const label = (methods: UserNodeMethod[], value: string) => methods.find((item) => item.id === value)?.label ?? humanize(value)

export function UserNodeMethodOverrideCell({ rowKey, method, methods, rowOverride, onChange, onPropagate }: Props) {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const isOverridden = rowOverride?.method != null
  return <div className="min-w-0" onContextMenu={(event) => { event.preventDefault(); setMenu({ x: event.clientX, y: event.clientY }) }}>
    <button type="button" className="w-full rounded-[4px] px-0 py-1 text-left font-semibold hover:bg-[#172033]">{label(methods, method)}</button>
    {menu && <VshaleInlineMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} items={[
      ...(isOverridden ? [{ label: 'Reset to global method', onSelect: () => onChange(rowKey, { method: undefined }) }] : []),
      ...methods.map((item) => ({ label: item.label, onSelect: () => onChange(rowKey, { method: item.id }) })),
      { label: 'Propagate ↑', onSelect: () => onPropagate(rowKey, { method }, 'up') },
      { label: 'Propagate ↓', onSelect: () => onPropagate(rowKey, { method }, 'down') },
    ]} />}
  </div>
}

function humanize(value: string) {
  return value
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase())
}
