// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it } from 'vitest'
import DepthAlignProperties from './DepthAlignProperties'
import type { DepthAlignConfig } from './types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

afterEach(() => {
  document.body.innerHTML = ''
})

const config: DepthAlignConfig = {
  wellId: 'well-1',
  wellName: 'WP-1',
  reference: { curveId: 'ref-1', curveName: 'GR_WL', unit: 'GAPI', wellId: 'well-1', wellName: 'WP-1' },
  target: { curveId: 'tgt-1', curveName: 'GR_MWD', unit: 'GAPI', wellId: 'well-1', wellName: 'WP-1' },
  anchors: [
    { id: 'a1', refDepth: 1000, tgtDepth: 1015 },
    { id: 'a2', refDepth: 1100, tgtDepth: 1130 },
  ],
}

async function renderProperties() {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => {
    root.render(<DepthAlignProperties documentId="depth-props" config={config} onConfigChange={() => undefined} />)
  })
  return { host, root }
}

it('does not list tie-point data in the properties panel', async () => {
  const { host, root } = await renderProperties()

  expect(host.textContent).toContain('Reference')
  expect(host.textContent).not.toContain('Tie points')
  expect(host.textContent).not.toContain('1000.00')
  expect(host.textContent).not.toContain('1015.00')
  expect(host.textContent).not.toContain('Clear all')

  await act(async () => root.unmount())
})

it('names the optimizer tab Optimized-DTW', async () => {
  const { host, root } = await renderProperties()

  const tab = Array.from(host.querySelectorAll('button')).find((button) => button.textContent === 'Optimized-DTW')
  expect(tab).toBeTruthy()

  await act(async () => {
    tab!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
  expect(host.textContent).toContain('Interval depth length')
  expect(host.textContent).toContain('Optimized-DTW sweeps these ranges')

  await act(async () => root.unmount())
})
