// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { expect, it, vi } from 'vitest'

import SonicControlPanel, { parseSharedLevels, sharedLevels } from './SonicControlPanel'
import { readConfig, resolveParams } from '../types'

function setup(overrides: Partial<ComponentProps<typeof SonicControlPanel>> = {}) {
  const props: ComponentProps<typeof SonicControlPanel> = {
    params: resolveParams(readConfig({})),
    onParam: vi.fn(),
    onStackLevels: vi.fn(),
    gamma: 1.8,
    onGamma: vi.fn(),
    depthIndex: 2,
    nLevels: 5,
    currentDepth: 102,
    depthMin: 100,
    depthMax: 104,
    onDepthIndex: vi.fn(),
    onRun: vi.fn(),
    onReset: vi.fn(),
    running: false,
    busy: false,
    job: null,
    stale: false,
    config: readConfig({}),
    onConfigChange: vi.fn(),
    wellId: 'well-1',
    ...overrides,
  }
  render(<SonicControlPanel {...props} />)
  return props
}

it('sends edited processing parameters and clamps them to the control range', () => {
  const props = setup()
  fireEvent.change(screen.getByLabelText('Filter length'), { target: { value: '71' } })
  expect(props.onParam).toHaveBeenCalledWith('filtLen', 71)

  fireEvent.change(screen.getByLabelText('Semblance thr'), { target: { value: '2' } })
  expect(props.onParam).toHaveBeenCalledWith('cohThr', 1)

})

it('maps a typed depth back to a level index', () => {
  const props = setup()
  fireEvent.change(screen.getByLabelText('Depth value'), { target: { value: '103' } })
  expect(props.onDepthIndex).toHaveBeenCalledWith(3)
})

it('runs, resets, and updates output settings', () => {
  const props = setup()
  fireEvent.click(screen.getByRole('button', { name: 'Reprocess logs' }))
  expect(props.onRun).toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Reset defaults' }))
  expect(props.onReset).toHaveBeenCalled()
  fireEvent.click(screen.getByLabelText('Write curves to the project'))
  expect(props.onConfigChange).toHaveBeenCalledWith({ writeCurves: false })
  fireEvent.change(screen.getByLabelText('Dataset name'), { target: { value: 'Sonic QC' } })
  expect(props.onConfigChange).toHaveBeenCalledWith({ datasetName: 'Sonic QC' })
})

it('tells database sources their outputs land in the source dataset', () => {
  setup({ config: readConfig({ datasetId: 'ds-1' }) })
  // The dataset-name box is replaced by the same-dataset hint: outputs go
  // into the waveform dataset itself, under the SONIC_LAB group.
  expect(screen.queryByLabelText('Dataset name')).toBeNull()
  expect(screen.getByText('Saved into this dataset · SONIC_LAB group')).toBeTruthy()
})

it('sends one physical NRSA aperture for both receiver and transmitter processing', () => {
  const props = setup()
  const select = screen.getByLabelText('MSTC receiver / transmitter positions')
  for (const option of ['3', '5', '7', '9', '11', '13']) {
    fireEvent.change(select, { target: { value: option } })
    expect(props.onStackLevels).toHaveBeenCalledWith(Number(option))
  }
})

it('delegates immediate aperture state to the view that owns map requests', () => {
  // The parent view owns the local aperture state because it also owns the
  // map and run payloads. This leaf control reports the physical selection.
  const props = setup()
  const select = () => screen.getByLabelText('MSTC receiver / transmitter positions') as HTMLSelectElement
  expect(select().value).toBe('7')
  fireEvent.change(select(), { target: { value: '5' } })
  expect(props.onStackLevels).toHaveBeenCalledWith(5)
  fireEvent.change(select(), { target: { value: '11' } })
  expect(props.onStackLevels).toHaveBeenLastCalledWith(11)
})

it('shows the physical receiver aperture for a legacy document with mismatched raw values', () => {
  expect(sharedLevels(9)).toBe('9')
  expect(sharedLevels(7)).toBe('7')
  expect(parseSharedLevels('11')).toBe(11)

  setup({ params: resolveParams(readConfig({ params: { nrsa: 5, nshots: 9 } })) })
  const select = screen.getByLabelText('MSTC receiver / transmitter positions') as HTMLSelectElement
  expect(select.value).toBe('5')
  const values = Array.from(select.options).map((option) => option.value)
  expect(values).toEqual(['3', '5', '7', '9', '11', '13'])
  expect(select.options[5]?.text).toBe('Full')
})
