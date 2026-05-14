// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { UserNodeParamRows } from './UserNodeParamRows'
import type { UserNodeParam } from './types'

describe('UserNodeParamRows', () => {
  it('keeps trailing decimals while editing number defaults', () => {
    const host = document.createElement('div')
    const root = createRoot(host)
    let rows: UserNodeParam[] = [{ id: 'rhob_ma', label: 'RHOB matrix', type: 'number', default: null, unit: null, min: null, max: null, options: [] }]
    const render = () => root.render(<UserNodeParamRows rows={rows} inputs={[{ id: 'nphi', label: 'NPHI', type: 'Curve', required: true, multiple: false, requirements: { dataset_types: [], measurements: ['neutron_porosity'], curve_names: [] } }]} onChange={(next) => { rows = next; render() }} />)
    act(render)
    const input = host.querySelector('input[aria-label="Default"]') as HTMLInputElement | null
    act(() => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set?.call(input, '2.')
      input?.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(input?.value).toBe('2.')
    act(() => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set?.call(input, '2.65')
      input?.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(input?.value).toBe('2.65')
    expect(rows[0]?.default).toBe(2.65)
    const endpoint = host.querySelector('select[aria-label="Endpoint link"]') as HTMLSelectElement | null
    act(() => {
      if (!endpoint) return
      endpoint.value = 'input:nphi'
      endpoint.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(rows[0]?.endpoint).toBe('min')
    expect(rows[0]?.scope).toBe('input:nphi')
    act(() => root.unmount())
  })
})
