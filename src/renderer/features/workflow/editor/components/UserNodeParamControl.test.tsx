// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { UserNodeParamControl } from './UserNodeParamControl'

describe('UserNodeParamControl', () => {
  it('allows decimal number input', () => {
    const host = document.createElement('div')
    const root = createRoot(host)
    const onChange = vi.fn()
    act(() => root.render(
      <UserNodeParamControl
        param={{ id: 'matrix_density', label: 'Matrix density', type: 'number', default: 2.65, options: [] }}
        value={2.65}
        onChange={onChange}
      />,
    ))
    const input = host.querySelector('input[type="number"]') as HTMLInputElement | null
    expect(input?.value).toBe('2.65')
    expect(input?.getAttribute('step')).toBe('any')
    act(() => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set?.call(input, '2.71')
      input?.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(onChange).toHaveBeenCalledWith(2.71, 'debounced')
    act(() => root.unmount())
  })
})
