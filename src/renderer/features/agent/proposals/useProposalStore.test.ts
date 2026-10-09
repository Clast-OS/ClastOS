// @vitest-environment jsdom
import { act } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { decideProposal, listPendingProposals } from './proposalsApi'
import { useProposalStore } from './useProposalStore'
import type { AgentProposal } from './types'

vi.mock('./proposalsApi', () => ({
  listPendingProposals: vi.fn(),
  decideProposal: vi.fn(),
}))

const listMock = listPendingProposals as unknown as ReturnType<typeof vi.fn>
const decideMock = decideProposal as unknown as ReturnType<typeof vi.fn>

const proposal = (overrides: Partial<AgentProposal> = {}): AgentProposal => ({
  proposal_id: 'p1',
  well_id: 'w1',
  kind: 'zones',
  title: 'Terminal picks',
  detail: '',
  payload: { dataset_name: 'Pi picks', zones: [{ name: 'Sand A', top_md: 1000.1, base_md: 1000.6 }] },
  status: 'pending',
  source: 'mcp',
  created_at: null,
  decided_at: null,
  decision_note: null,
  applied_dataset_id: null,
  ...overrides,
})

beforeEach(() => {
  vi.useRealTimers()
  useProposalStore.getState().stopPolling()
  useProposalStore.setState({ pending: [], loading: false, error: null, lastFetchedAt: null })
  vi.clearAllMocks()
})

test('fetchPending stores proposals and clears them without a project', async () => {
  listMock.mockResolvedValue([proposal()])
  await act(async () => {
    await useProposalStore.getState().fetchPending('project-1')
  })
  expect(useProposalStore.getState().pending).toHaveLength(1)
  expect(listMock).toHaveBeenCalledWith('project-1')

  await act(async () => {
    await useProposalStore.getState().fetchPending(null)
  })
  expect(useProposalStore.getState().pending).toHaveLength(0)
})

test('fetchPending surfaces plain-English errors', async () => {
  listMock.mockRejectedValue(new Error('Backend is down.'))
  await act(async () => {
    await useProposalStore.getState().fetchPending('project-1')
  })
  expect(useProposalStore.getState().error).toBe('Backend is down.')
})

test('decide removes the proposal from pending', async () => {
  decideMock.mockResolvedValue(proposal({ status: 'accepted', applied_dataset_id: 'd1' }))
  useProposalStore.setState({ pending: [proposal()] })
  await act(async () => {
    const updated = await useProposalStore.getState().decide('p1', 'accepted')
    expect(updated?.applied_dataset_id).toBe('d1')
  })
  expect(useProposalStore.getState().pending).toHaveLength(0)
  expect(decideMock).toHaveBeenCalledWith('p1', 'accepted', {})
})

test('startPolling fetches immediately and every interval', async () => {
  vi.useFakeTimers()
  listMock.mockResolvedValue([])
  await act(async () => {
    useProposalStore.getState().startPolling('project-1')
  })
  expect(listMock).toHaveBeenCalledTimes(1)
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5000)
  })
  expect(listMock).toHaveBeenCalledTimes(2)
  act(() => {
    useProposalStore.getState().stopPolling()
  })
  await act(async () => {
    await vi.advanceTimersByTimeAsync(10000)
  })
  expect(listMock).toHaveBeenCalledTimes(2)
})
