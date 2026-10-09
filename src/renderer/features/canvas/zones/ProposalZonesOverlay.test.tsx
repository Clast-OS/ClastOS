// @vitest-environment jsdom
import { render, screen } from '../../../test-utils'
import { expect, test } from 'vitest'
import { ProposalZonesOverlay } from './ProposalZonesOverlay'
import { useProposalStore } from '../../agent/proposals/useProposalStore'
import type { ZoneTrackView } from './types'

const view = (overrides: Partial<ZoneTrackView> = {}): ZoneTrackView => ({
  panelId: 'panel-1',
  panelName: 'Panel',
  track: { trackId: 'track-1', trackType: 'zones', zoneWellId: 'w1' } as ZoneTrackView['track'],
  x: 80,
  width: 96,
  height: 500,
  depthFrom: 1000,
  depthTo: 1010,
  pixelsPerUnit: 50,
  dataset: null,
  slots: [],
  ...overrides,
})

const seed = () => {
  useProposalStore.setState({
    pending: [{
      proposal_id: 'p1',
      well_id: 'w1',
      kind: 'zones',
      title: 'Terminal picks',
      detail: '',
      payload: { zones: [{ name: 'Sand A', top_md: 1000.1, base_md: 1000.6 }] },
      status: 'pending',
      source: 'mcp',
      created_at: null,
      decided_at: null,
      decision_note: null,
      applied_dataset_id: null,
    }],
    loading: false,
    error: null,
    lastFetchedAt: Date.now(),
  })
}

test('renders nothing without pending proposals', () => {
  useProposalStore.setState({ pending: [], loading: false, error: null, lastFetchedAt: null })
  const { container } = render(<ProposalZonesOverlay views={[view()]} />)
  expect(container.innerHTML).toBe('')
})

test('renders purple bands at the proposed depths on matching tracks', () => {
  seed()
  render(<ProposalZonesOverlay views={[view()]} />)
  const band = screen.getByTitle('Terminal picks — Sand A')
  expect(band.textContent).toContain('Sand A')
  const inner = band.firstElementChild as HTMLElement
  expect(inner.className).toContain('border-[#8B5CF6]')
  // (1000.1 - 1000) * 50 ≈ 5px top, 0.5 * 50 = 25px tall
  expect(parseFloat(inner.style.top)).toBeCloseTo(5, 6)
  expect(parseFloat(inner.style.height)).toBeCloseTo(25, 6)
})

test('skips tracks for other wells', () => {
  seed()
  const other = view({ track: { trackId: 'track-2', trackType: 'zones', zoneWellId: 'w2' } as ZoneTrackView['track'] })
  render(<ProposalZonesOverlay views={[other]} />)
  expect(screen.queryByTitle('Terminal picks — Sand A')).toBeNull()
})
