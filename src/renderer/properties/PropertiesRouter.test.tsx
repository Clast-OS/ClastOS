// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { PropertiesRouter } from './PropertiesRouter'

vi.mock('../features/histogram/components/HistogramPropertiesPanel', () => ({
  default: ({ documentId }: { documentId: string }) => <div>HistogramProps:{documentId}</div>,
}))

it('routes histogram document contexts to the histogram properties panel', () => {
  const view = render(<PropertiesRouter context={{ type: 'histogram_document', documentId: 'hist-1' }} />)
  expect(view.container.textContent).toContain('HistogramProps:hist-1')
})
