// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { VshalePreviewRows } from './VshalePreviewRows'
import { mergeRowOverride, type VshaleConfig, type VshaleRowOverride } from './vshaleConfig'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function Harness() {
  const [config, setConfig] = useState<VshaleConfig>({ method: 'linear', gr_min_source: 'default_10', gr_max_source: 'default_150', gr_min_manual: null, gr_max_manual: null, zone_clipping: 'endpoints_only', endpoint_overrides: {} })
  const rows = [
    { key: 'row_1', wellId: 'well_1', wellName: '15/9-19', zoneName: 'zone_1', topMd: 1000, baseMd: 1100, grCurveId: 'curve_1', grCurveName: 'GR' },
    { key: 'row_2', wellId: 'well_1', wellName: '15/9-19', zoneName: 'zone_2', topMd: 1100, baseMd: 1200, grCurveId: 'curve_1', grCurveName: 'GR' },
    { key: 'row_3', wellId: 'well_1', wellName: '15/9-19', zoneName: 'zone_3', topMd: 1200, baseMd: 1300, grCurveId: 'curve_1', grCurveName: 'GR' },
  ]
  const stats = {
    row_1: { p5: 8, p95: 98, min_value: 11, max_value: 145, mean: 50, median: 48 },
    row_2: { p5: 12, p95: 99, min_value: 12, max_value: 146, mean: 51, median: 49 },
    row_3: { p5: 30, p95: 120, min_value: 15, max_value: 150, mean: 60, median: 58 },
  }
  const onRowChange = (key: string, patch: VshaleRowOverride) => setConfig((current) => ({ ...current, endpoint_overrides: mergeRowOverride(current, key, patch) }))
  const onPropagate = (key: string, patch: VshaleRowOverride, direction: 'up' | 'down') => {
    const at = rows.findIndex((row) => row.key === key)
    const targets = direction === 'up' ? rows.slice(0, at) : rows.slice(at + 1)
    setConfig((current) => ({ ...current, endpoint_overrides: targets.reduce<Record<string, VshaleRowOverride>>((overrides, row) => mergeRowOverride({ ...current, endpoint_overrides: overrides }, row.key, patch), current.endpoint_overrides ?? {}) }))
  }
  return <VshalePreviewRows rows={rows} config={config} stats={stats} globalStats={{ p5: 13, p95: 99, min_value: 10, max_value: 150, mean: 49, median: 47 }} onRowChange={onRowChange} onPropagate={onPropagate} />
}

const click = (node: Element | null | undefined) => act(() => { node?.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
const contextMenu = (node: Element | null | undefined) => act(() => { node?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 24, clientY: 24 })) })

describe('VshalePreviewRows', () => {
  it('switches row sources, propagates values and methods, and can reset them inline', () => {
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    act(() => root.render(<Harness />))
    const buttons = () => Array.from(host.querySelectorAll('button'))
    contextMenu(buttons()[3])
    click(Array.from(document.body.querySelectorAll('button')).find((item) => item.textContent === 'P5'))
    expect(host.textContent).toContain('12.0')
    contextMenu(buttons().find((item) => item.textContent?.includes('12.0')))
    click(Array.from(document.body.querySelectorAll('button')).find((item) => item.textContent === 'Propagate ↑'))
    expect(host.textContent).toContain('8.0')
    contextMenu(buttons().find((item) => item.textContent?.includes('12.0')))
    click(Array.from(document.body.querySelectorAll('button')).find((item) => item.textContent === 'Propagate ↓'))
    expect(host.textContent).toContain('30.0')
    contextMenu(buttons().find((item) => item.textContent === 'Linear'))
    click(Array.from(document.body.querySelectorAll('button')).find((item) => item.textContent === 'Clavier'))
    expect(host.textContent).toContain('Clavier')
    contextMenu(buttons().find((item) => item.textContent === 'Clavier'))
    click(Array.from(document.body.querySelectorAll('button')).find((item) => item.textContent === 'Propagate ↓'))
    expect(host.textContent?.match(/Clavier/g)?.length).toBe(3)
    contextMenu(buttons().find((item) => item.textContent === 'Clavier'))
    click(Array.from(document.body.querySelectorAll('button')).find((item) => item.textContent === 'Reset to global method'))
    expect((host.textContent?.match(/Linear/g)?.length ?? 0) > 0).toBeTruthy()
    contextMenu(buttons().find((item) => item.textContent?.includes('12.0')))
    click(Array.from(document.body.querySelectorAll('button')).find((item) => item.textContent === 'Reset to global'))
    expect(host.textContent).toContain('10.0')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })
})
