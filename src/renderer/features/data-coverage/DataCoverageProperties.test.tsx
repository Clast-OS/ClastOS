// @vitest-environment jsdom
import { fireEvent, render, screen } from '../../test-utils'
import { expect, it, vi } from 'vitest'
import DataCoverageProperties from './DataCoverageProperties'

it('changes coverage bar color mode from the properties tab', () => {
  const onConfigChange = vi.fn()
  render(
    <DataCoverageProperties
      documentId="coverage-1"
      config={{ wellId: 'well-1', wellName: 'Well 1', colorMode: 'randomized' }}
      onConfigChange={onConfigChange}
    />,
  )

  fireEvent.change(screen.getByLabelText('Bar colors'), { target: { value: 'monochrome' } })
  expect(onConfigChange).toHaveBeenCalledWith({ colorMode: 'monochrome' })
})

it('keeps an explicit empty filter when None is clicked', () => {
  const onConfigChange = vi.fn()
  render(
    <DataCoverageProperties
      documentId="coverage-1"
      config={{ wellId: 'well-1', wellName: 'Well 1', colorMode: 'randomized' }}
      onConfigChange={onConfigChange}
    />,
  )
  fireEvent.click(screen.getAllByText('None')[0])
  expect(onConfigChange).toHaveBeenCalledWith({ wellFilterIds: [] })
})
