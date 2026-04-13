// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { VshalePreviewRows } from './VshalePreviewRows'
import { mergeRowOverride, type VshaleConfig } from './vshaleConfig'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function Harness() {
  const [config, setConfig] = useState<VshaleConfig>({ method: 'linear', gr_min_source: 'default_10', gr_max_source: 'default_150', gr_min_manual: null, gr_max_manual: null, zone_clipping: 'endpoints_only', endpoint_overrides: {} })
  return <VshalePreviewRows rows={[{ key: 'row_1', wellId: 'well_1', wellName: '15/9-19', zoneName: 'zone_1', topMd: 1000, baseMd: 1100, grCurveId: 'curve_1', grCurveName: 'GR' }]} config={config} stats={{ row_1: { p5: 12, p95: 98, min_value: 11, max_value: 145, mean: 50, median: 48 } }} globalStats={{ p5: 13, p95: 99, min_value: 10, max_value: 150, mean: 49, median: 47 }} onRowChange={(key, patch) => setConfig((current) => ({ ...current, endpoint_overrides: mergeRowOverride(current, key, patch) }))} />
}

const click = (node: Element | null | undefined) => act(() => { node?.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
const contextMenu = (node: Element | null | undefined) => act(() => { node?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 24, clientY: 24 })) })

describe('VshalePreviewRows', () => {
  it('switches a row source inline and can reset it back to the global value', () => {
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    act(() => root.render(<Harness />))
    contextMenu(Array.from(host.querySelectorAll('button')).find((item) => item.textContent?.includes('10.0')))
    click(Array.from(document.body.querySelectorAll('button')).find((item) => item.textContent === 'P5'))
    expect(host.textContent).toContain('12.0')
    contextMenu(Array.from(host.querySelectorAll('button')).find((item) => item.textContent?.includes('12.0')))
    click(Array.from(document.body.querySelectorAll('button')).find((item) => item.textContent === 'Reset to global'))
    expect(host.textContent).toContain('10.0')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })
})
