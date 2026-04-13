import { useEffect, useRef } from 'react'

interface Item { label: string; onSelect: () => void }
interface Props { x: number; y: number; items: Item[]; onClose: () => void }

export function VshaleInlineMenu({ x, y, items, onClose }: Props) {
  const ref = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const close = (event: PointerEvent) => !ref.current?.contains(event.target as Node) && onClose()
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [onClose])
  return <div ref={ref} className="fixed z-50 min-w-40 rounded-[6px] border border-[#1E2530] bg-[#0D1117] p-1 shadow-xl" style={{ left: x, top: y }}>
    {items.map((item) => <button key={item.label} type="button" className="block w-full rounded-[4px] px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-[#172033]" onClick={() => { item.onSelect(); onClose() }}>{item.label}</button>)}
  </div>
}
