import { describe, expect, it } from 'vitest'
import ReactDOMServer from 'react-dom/server'
import { ReadinessCard } from './ReadinessCard'

describe('ReadinessCard', () => {
  it('renders the downstream node label in the status and action copy', () => {
    const html = ReactDOMServer.renderToStaticMarkup(
      <ReadinessCard
        readiness={{ status: 'ready', blockers: [], warnings: [] }}
        onPass={() => {}}
        isPassing={false}
        targetLabel="VShale from SP"
      />
    )
    expect(html).toContain('Ready for VShale from SP')
    expect(html).toContain('Pass to VShale from SP')
  })
})
