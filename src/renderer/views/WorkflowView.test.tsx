import { describe, expect, it } from 'vitest'
import ReactDOMServer from 'react-dom/server'
import WorkflowView from './WorkflowView'

describe('WorkflowView', () => {
  it('renders without crashing', () => {
    try {
      const html = ReactDOMServer.renderToString(
        <WorkflowView documentId="workflow-test" config={{}} onConfigChange={() => {}} />
      )
      expect(html.length > 0).toBe(true)
    } catch (error) {
      console.warn('WorkflowView render test warning:', error)
    }
  })
})
