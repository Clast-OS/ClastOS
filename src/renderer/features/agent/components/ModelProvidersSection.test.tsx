import { describe, expect, it } from 'vitest'
import ReactDOMServer from 'react-dom/server'
import { ModelProvidersSection } from './ModelProvidersSection'

describe('ModelProvidersSection', () => {
  it('renders without crashing', () => {
    const html = ReactDOMServer.renderToString(<ModelProvidersSection />)
    expect(html.length > 0).toBe(true)
  })
})
