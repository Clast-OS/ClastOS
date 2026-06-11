// @vitest-environment jsdom
import { fireEvent, render } from '../../test-utils'
import { describe, expect, it, vi } from 'vitest'
import { userNodeFixture } from './userNodeTestFixture'

vi.mock('./UserNodeRunPanel', () => ({
  UserNodeRunPanel: ({ node }: { node: { id: string } }) => <div>Run panel for {node.id}</div>,
}))

describe('UserNodeCard', () => {
  it('reveals the run panel from the visible card UI', async () => {
    const { UserNodeCard } = await import('./UserNodeCard')
    const view = render(<UserNodeCard node={userNodeFixture} onEdit={() => {}} />)

    expect(view.queryByText('Run panel for vsh')).toBe(null)
    fireEvent.click(view.getByRole('button', { name: 'Run node' }))
    expect(view.getByText('Run panel for vsh')).toBeTruthy()
  })
})
