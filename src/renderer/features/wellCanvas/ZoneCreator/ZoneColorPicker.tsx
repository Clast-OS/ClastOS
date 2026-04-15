import { useEffect, useRef } from 'react'
import { DEFAULT_PALETTE } from '../trackTypes/zonesSlotColors'

interface Props {
  currentColor: string | null
  onPick: (color: string) => void
  onClose: () => void
}

export function ZoneColorPicker({ currentColor, onPick, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [onClose])

  return (
    <div
      ref={ref}
      className="absolute z-50 bg-gray-900 border border-gray-700 rounded-lg shadow-xl p-2"
      style={{ top: '100%', left: 0, minWidth: 120 }}
    >
      <div className="grid grid-cols-4 gap-1">
        {DEFAULT_PALETTE.map((color) => (
          <button
            key={color}
            type="button"
            onClick={() => { onPick(color); onClose() }}
            className="w-6 h-6 rounded border-2 transition-transform hover:scale-110"
            style={{
              backgroundColor: color,
              borderColor: currentColor === color ? 'white' : 'transparent',
            }}
            title={color}
          />
        ))}
      </div>
    </div>
  )
}
