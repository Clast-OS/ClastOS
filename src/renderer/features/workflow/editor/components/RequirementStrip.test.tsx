// @vitest-environment jsdom
import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ScopeRequirement } from '../contracts/scopeV1'
import { RequirementStrip } from './RequirementStrip'

function props(overrides: Partial<Parameters<typeof RequirementStrip>[0]> = {}) {
  return {
    requirement: null,
    requirements: [],
    onClear: vi.fn(),
    onRestore: vi.fn(),
    onAddRequirement: vi.fn(),
    onRemoveRequirement: vi.fn(),
    isConnected: true,
    ...overrides,
  }
}

describe('RequirementStrip', () => {
  it('shows the connect hint without chips when unconnected and empty', () => {
    const view = render(<RequirementStrip {...props({ isConnected: false })} />)
    expect(view.container.textContent).toContain('Connect a node to see what I need.')
    expect(view.container.textContent).not.toContain('No requirement set.')
  })

  it('offers restore when connected with no requirements', () => {
    const callbacks = props()
    const view = render(<RequirementStrip {...callbacks} />)
    expect(view.container.textContent).toContain('No requirement set.')
    fireEvent.click(view.getByText('Restore requirement'))
    expect(callbacks.onRestore).toHaveBeenCalledTimes(1)
  })

  it('adds a manual measurement requirement from the adder', () => {
    const callbacks = props()
    const view = render(<RequirementStrip {...callbacks} />)
    fireEvent.change(view.getByLabelText('New requirement value'), { target: { value: 'gamma_ray' } })
    fireEvent.click(view.getByLabelText('Add requirement'))
    expect(callbacks.onAddRequirement).toHaveBeenCalledWith({
      axis: 'measurement',
      value: 'gamma_ray',
      source: 'manual_override',
    })
  })

  it('adds a mnemonic requirement after switching axis', () => {
    const callbacks = props()
    const view = render(<RequirementStrip {...callbacks} />)
    fireEvent.click(view.getByText('Mnemonic'))
    fireEvent.change(view.getByLabelText('New requirement value'), { target: { value: 'RHOB' } })
    fireEvent.click(view.getByLabelText('Add requirement'))
    expect(callbacks.onAddRequirement).toHaveBeenCalledWith({
      axis: 'mnemonic',
      value: 'RHOB',
      source: 'manual_override',
    })
  })

  it('ignores blank values in the adder', () => {
    const callbacks = props()
    const view = render(<RequirementStrip {...callbacks} />)
    fireEvent.change(view.getByLabelText('New requirement value'), { target: { value: '   ' } })
    expect(view.getByLabelText('Add requirement')).toBeDisabled()
  })

  it('renders one chip per requirement and removes by index', () => {
    const requirements: ScopeRequirement[] = [
      { axis: 'measurement', value: 'gamma_ray', source: 'manual_override' },
      { axis: 'mnemonic', value: 'RHOB', source: 'manual_override' },
    ]
    const callbacks = props({ requirements })
    const view = render(<RequirementStrip {...callbacks} />)
    expect(view.container.textContent).toContain('gamma_ray')
    expect(view.container.textContent).toContain('RHOB')
    fireEvent.click(view.getByLabelText('Remove requirement RHOB'))
    expect(callbacks.onRemoveRequirement).toHaveBeenCalledWith(1)
    expect(callbacks.onClear).not.toHaveBeenCalled()
  })

  it('clears everything when the only chip is removed', () => {
    const callbacks = props({
      requirement: { axis: 'measurement', value: 'gamma_ray', source: 'manual_override' },
      requirements: [{ axis: 'measurement', value: 'gamma_ray', source: 'manual_override' }],
    })
    const view = render(<RequirementStrip {...callbacks} />)
    fireEvent.click(view.getByLabelText('Remove requirement gamma_ray'))
    expect(callbacks.onClear).toHaveBeenCalledTimes(1)
  })
})
