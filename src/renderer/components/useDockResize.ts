import { useCallback, useRef } from 'react'

interface UseDockResizeOptions {
  onResize: (width: number) => void
  edge: 'right' | 'left'
}

export function useDockResize({ onResize, edge }: UseDockResizeOptions) {
  const startXRef = useRef(0)
  const startWidthRef = useRef(0)

  const onMouseDown = useCallback(
    (e: React.MouseEvent, currentWidth: number) => {
      e.preventDefault()
      startXRef.current = e.clientX
      startWidthRef.current = currentWidth

      const onMouseMove = (mv: MouseEvent) => {
        const delta = mv.clientX - startXRef.current
        const newWidth = edge === 'right'
          ? startWidthRef.current + delta
          : startWidthRef.current - delta
        onResize(newWidth)
      }

      const onMouseUp = () => {
        window.removeEventListener('mousemove', onMouseMove)
        window.removeEventListener('mouseup', onMouseUp)
      }

      window.addEventListener('mousemove', onMouseMove)
      window.addEventListener('mouseup', onMouseUp)
    },
    [onResize, edge]
  )

  return { onMouseDown }
}
