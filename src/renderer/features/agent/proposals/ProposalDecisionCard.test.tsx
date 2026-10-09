// @vitest-environment jsdom
import { render, screen } from '../../../test-utils'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { ProposalDecisionCard } from './ProposalDecisionCard'
import { useProposalStore } from './useProposalStore'
import { useProjectStore } from '../../../shared/stores/projectStore'
import { decideProposal } from './proposalsApi'
import { applyAcceptedProposal } from './applyAcceptedProposal'
import type { AgentProposal } from './types'

vi.mock('./proposalsApi', () => ({
  listPendingProposals: vi.fn(async () => []),
  decideProposal: vi.fn(),
}))
vi.mock('./applyAcceptedProposal', () => ({ applyAcceptedProposal: vi.fn() }))
vi.mock('./openProposalWell', () => ({ openProposalWell: vi.fn() }))

const decideMock = decideProposal as unknown as ReturnType<typeof vi.fn>
const applyMock = applyAcceptedProposal as unknown as ReturnType<typeof vi.fn>

const proposal = (): AgentProposal => ({
  proposal_id: 'p1',
  well_id: 'w1',
  kind: 'zones',
  title: 'Terminal picks',
  detail: 'Two sands.',
  payload: { dataset_name: 'Pi picks', zones: [{ name: 'Sand A', top_md: 1000.1, base_md: 1000.6 }] },
  status: 'pending',
  source: 'mcp',
  created_at: null,
  decided_at: null,
  decision_note: null,
  applied_dataset_id: null,
})

beforeEach(() => {
  vi.clearAllMocks()
  useProposalStore.setState({ pending: [proposal()], loading: false, error: null, lastFetchedAt: Date.now() })
  useProjectStore.setState({ wells: [{ well_id: 'w1', well_name: 'A-1' }] } as never)
})

test('accept records the decision and shows the new dataset', async () => {
  const user = userEvent.setup()
  decideMock.mockResolvedValue({ ...proposal(), status: 'accepted', applied_dataset_id: 'd1' })
  render(<ProposalDecisionCard />)
  expect(screen.getByText('Terminal picks')).toBeTruthy()
  expect(screen.getByText('Terminal')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Accept' }))
  expect(decideMock).toHaveBeenCalledWith('p1', 'accepted', {})
  expect(applyMock).toHaveBeenCalled()
  expect(applyMock.mock.calls[0][1]).toBe('d1')
})

test('reject records rejection without applying', async () => {
  const user = userEvent.setup()
  decideMock.mockResolvedValue({ ...proposal(), status: 'rejected' })
  render(<ProposalDecisionCard />)
  await user.click(screen.getByRole('button', { name: 'Reject' }))
  expect(decideMock).toHaveBeenCalledWith('p1', 'rejected', {})
  expect(applyMock).not.toHaveBeenCalled()
})

test('modify validates before accepting', async () => {
  const user = userEvent.setup()
  decideMock.mockResolvedValue({ ...proposal(), status: 'accepted', applied_dataset_id: 'd1' })
  render(<ProposalDecisionCard />)
  await user.click(screen.getByRole('button', { name: 'Modify' }))
  const top = screen.getByLabelText('Zone 1 top')
  await user.clear(top)
  await user.type(top, 'not-a-number')
  await user.click(screen.getByRole('button', { name: 'Accept modified' }))
  expect(screen.getByText('Zone 1 needs numbers with top above base.')).toBeTruthy()
  expect(decideMock).not.toHaveBeenCalled()

  await user.clear(top)
  await user.type(top, '1000.2')
  await user.click(screen.getByRole('button', { name: 'Accept modified' }))
  expect(decideMock).toHaveBeenCalledWith('p1', 'accepted', {
    zones: [{ name: 'Sand A', top_md: 1000.2, base_md: 1000.6 }],
  })
})
