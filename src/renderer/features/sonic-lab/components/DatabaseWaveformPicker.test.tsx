// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { DatabaseWaveformSources } from '../api'
import DatabaseWaveformPicker, { firstDatabasePick, pickForDataset } from './DatabaseWaveformPicker'

const SOURCES: DatabaseWaveformSources = {
  project_id: 'p1',
  unit_system: 'm',
  wells: [
    {
      well_id: 'w1',
      well_name: 'WELL-A',
      datasets: [
        {
          dataset_id: 'ds-1',
          dataset_name: 'Sonic DB',
          dataset_type: 'DLIS',
          default_channel: 'WFA3_MONO',
          processable_channels: 1,
          channels: [
            {
              channel_name: 'FPAR',
              shape: [8, 4],
              n_levels: 8,
              n_receivers: null,
              n_samples: null,
              value_dtype: 'float32',
              depth_from: 10,
              depth_to: 14,
              processable: false,
              reason: 'Stored as a 2-D array; the STC kernel needs (levels, receivers, samples).',
            },
            {
              channel_name: 'WFA3_MONO',
              shape: [8, 13, 512],
              n_levels: 8,
              n_receivers: 13,
              n_samples: 512,
              value_dtype: 'int16',
              depth_from: 10,
              depth_to: 14,
              processable: true,
              reason: null,
            },
          ],
        },
      ],
    },
    {
      well_id: 'w2',
      well_name: 'WELL-B',
      datasets: [
        {
          dataset_id: 'ds-2',
          dataset_name: 'Sonic DB 2',
          dataset_type: 'DLIS',
          default_channel: 'WFA5_DIP',
          processable_channels: 1,
          channels: [
            {
              channel_name: 'WFA5_DIP',
              shape: [4, 8, 128],
              n_levels: 4,
              n_receivers: 8,
              n_samples: 128,
              value_dtype: 'int16',
              depth_from: 20,
              depth_to: 22,
              processable: true,
              reason: null,
            },
          ],
        },
      ],
    },
  ],
  stats: { wells: 2, datasets: 2, channels: 3, processable_channels: 2 },
}

describe('DatabaseWaveformPicker', () => {
  it('narrows datasets and channels through the linked selects', () => {
    const onChange = vi.fn()
    render(
      <DatabaseWaveformPicker
        sources={SOURCES}
        error={null}
        datasetId="ds-1"
        channel="WFA3_MONO"
        onChange={onChange}
      />,
    )

    expect(screen.getByText(/8 levels · 8 × 13 × 512/)).toBeTruthy()
    expect(screen.getByText(/10\.0–14\.0 m/)).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Waveform well'), {
      target: { value: 'w2' },
    })
    expect(onChange).toHaveBeenCalledWith({ datasetId: 'ds-2', channel: 'WFA5_DIP' })
  })

  it('explains a channel the STC kernel cannot read', () => {
    render(
      <DatabaseWaveformPicker
        sources={SOURCES}
        error={null}
        datasetId="ds-1"
        channel="FPAR"
        onChange={() => {}}
      />,
    )
    expect(screen.getByText(/STC kernel needs/)).toBeTruthy()
    expect(screen.getByRole('option', { name: /FPAR · not processable/ })).toBeTruthy()
  })

  it('reports an empty project and a listing failure plainly', () => {
    const { rerender } = render(
      <DatabaseWaveformPicker
        sources={{ ...SOURCES, wells: [], stats: { wells: 0, datasets: 0, channels: 0, processable_channels: 0 } }}
        error={null}
        datasetId={null}
        channel={null}
        onChange={() => {}}
      />,
    )
    expect(screen.getByText(/No waveforms are loaded in this project/)).toBeTruthy()

    rerender(
      <DatabaseWaveformPicker
        sources={null}
        error="Could not list loaded waveforms: offline"
        datasetId={null}
        channel={null}
        onChange={() => {}}
      />,
    )
    expect(screen.getByText(/offline/)).toBeTruthy()
  })
})

describe('pick helpers', () => {
  it('prefers a processable channel over a flat parameter array', () => {
    expect(pickForDataset(SOURCES.wells[0].datasets[0])).toEqual({
      datasetId: 'ds-1',
      channel: 'WFA3_MONO',
    })
  })

  it('seeds from the first dataset that can actually be processed', () => {
    expect(firstDatabasePick(SOURCES.wells)).toEqual({
      datasetId: 'ds-1',
      channel: 'WFA3_MONO',
    })
    expect(firstDatabasePick([])).toBeNull()
  })
})
