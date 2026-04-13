import { useState } from 'react'
import type { VshaleRowOverride } from './vshaleConfig'
import { METHOD_OPTIONS, methodLabel } from './vshaleConfig'
import { VshaleInlineMenu } from './VshaleInlineMenu'

interface Props { rowKey: string; method: string; onChange: (key: string, patch: VshaleRowOverride) => void }

export function VshaleMethodCell({ rowKey, method, onChange }: Props) {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  return <div onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }) }}>
    <button type="button" className="w-full rounded-[4px] px-1 py-1 text-left hover:bg-[#172033]">{methodLabel(method)}</button>
    {menu && <VshaleInlineMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} items={METHOD_OPTIONS.map(([value, label]) => ({ label, onSelect: () => onChange(rowKey, { method: value }) }))} />}
  </div>
}
