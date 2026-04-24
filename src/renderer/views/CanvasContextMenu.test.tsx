// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import CanvasContextMenu from './CanvasContextMenu'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

afterEach(() => {
  document.body.innerHTML = ''
})

it('suppresses secondary context menus inside the custom canvas menu', async () => {
  const host = document.createElement('div')
  const parent = document.createElement('div')
  let bubbled = false
  parent.addEventListener('contextmenu', () => { bubbled = true })
  parent.appendChild(host)
  document.body.appendChild(parent)
  const root = createRoot(host)
  await act(async () => {
    root.render(
      <CanvasContextMenu
        x={10}
        y={20}
        crosshairEnabled={false}
        showCurveFillActions={false}
        showBetweenFillAction={false}
        onAddTrack={vi.fn()}
        onAddDepthTrack={vi.fn()}
        onCreateZones={vi.fn()}
        onSave={vi.fn()}
        onToggleCrosshair={vi.fn()}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onResetZoom={vi.fn()}
        onClose={vi.fn()}
      />
    )
  })
  const menu = host.firstElementChild
  const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
  const allowed = menu?.dispatchEvent(event)
  expect(allowed).toBe(false)
  expect(bubbled).toBe(false)
  await act(async () => root.unmount())
})
