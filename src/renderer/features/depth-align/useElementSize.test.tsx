// @vitest-environment jsdom
import { act, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useElementSize } from './useElementSize'

let observerCallback: ResizeObserverCallback | null = null

class StubResizeObserver {
  constructor(callback: ResizeObserverCallback) {
    observerCallback = callback
  }
  observe() {}
  unobserve() {}
  disconnect() {}
}

function borderBoxEntry(width: number, height: number, includeBorderBox = true): ResizeObserverEntry[] {
  return [{
    borderBoxSize: includeBorderBox ? [{ inlineSize: width, blockSize: height }] : undefined,
  } as unknown as ResizeObserverEntry]
}

let latest = { width: 0, height: 0 }

function Harness() {
  const { ref, size } = useElementSize<HTMLDivElement>()
  latest = size
  return <div ref={ref} data-testid="size-host" />
}

function fire(entries: ResizeObserverEntry[]) {
  act(() => {
    observerCallback?.(entries, {} as ResizeObserver)
  })
}

afterEach(() => {
  observerCallback = null
  vi.unstubAllGlobals()
})

describe('useElementSize', () => {
  it('floors the border-box measurement', () => {
    vi.stubGlobal('ResizeObserver', StubResizeObserver)
    render(<Harness />)
    expect(observerCallback).not.toBeNull()

    fire(borderBoxEntry(800.7, 600.2))
    expect(latest).toEqual({ width: 800, height: 600 })
  })

  it('ignores client-box flips: only border-box changes update the size (scrollbar feedback loop)', () => {
    vi.stubGlobal('ResizeObserver', StubResizeObserver)
    render(<Harness />)

    fire(borderBoxEntry(800.7, 600.2))
    expect(latest).toEqual({ width: 800, height: 600 })

    // Scrollbar flips change the client box by a few px but not the border
    // box; values that floor to the same size must not change the state.
    fire(borderBoxEntry(800.1, 600.9))
    expect(latest).toEqual({ width: 800, height: 600 })

    fire(borderBoxEntry(1000.4, 700.6))
    expect(latest).toEqual({ width: 1000, height: 700 })
  })

  it('updates when the border box actually changes', () => {
    vi.stubGlobal('ResizeObserver', StubResizeObserver)
    render(<Harness />)

    fire(borderBoxEntry(800, 600))
    fire(borderBoxEntry(1000, 700))
    expect(latest).toEqual({ width: 1000, height: 700 })
  })

  it('falls back to the bounding rect when borderBoxSize is unavailable', () => {
    vi.stubGlobal('ResizeObserver', StubResizeObserver)
    render(<Harness />)
    const element = document.querySelector('[data-testid="size-host"]') as HTMLDivElement
    element.getBoundingClientRect = () => ({ width: 400.9, height: 300.4 }) as DOMRect

    fire(borderBoxEntry(0, 0, false))
    expect(latest).toEqual({ width: 400, height: 300 })
  })
})
