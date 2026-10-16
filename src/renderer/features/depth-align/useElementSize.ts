import { useEffect, useRef, useState } from 'react'

/**
 * Measure an element's layout (border-box) size; falls back to a window resize
 * listener when ResizeObserver is unavailable (jsdom tests).
 *
 * The measurement deliberately ignores scrollbar visibility: measuring the
 * client box makes a child that exactly fills the container toggle the
 * scrollbars forever (child sizes to the client box → scrollbars flip → the
 * client box changes → the observer fires again). The border box is
 * scrollbar-independent, and flooring the values keeps the measured child
 * inside the content box.
 */
export function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })

  useEffect(() => {
    const element = ref.current
    if (!element) return

    const update = (width: number, height: number) => {
      const next = { width: Math.floor(width), height: Math.floor(height) }
      setSize((previous) => (
        previous.width === next.width && previous.height === next.height ? previous : next
      ))
    }
    const measure = () => {
      const rect = element.getBoundingClientRect()
      update(rect.width, rect.height)
    }

    measure()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return () => window.removeEventListener('resize', measure)
    }

    const observer = new ResizeObserver((entries) => {
      const borderBox = entries[0]?.borderBoxSize?.[0]
      if (borderBox) update(borderBox.inlineSize, borderBox.blockSize)
      else measure()
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return { ref, size }
}
