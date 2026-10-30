import { useMemo } from 'react'
import { AlertTriangle } from 'lucide-react'

import type {
  DatabaseWaveformDataset,
  DatabaseWaveformSources,
  DatabaseWaveformWell,
} from '../api'

export interface WaveformPick {
  datasetId: string | null
  channel: string | null
}

interface Props {
  sources: DatabaseWaveformSources | null
  error: string | null
  datasetId: string | null
  channel: string | null
  onChange: (pick: WaveformPick) => void
}

interface DatasetEntry {
  well: DatabaseWaveformWell
  dataset: DatabaseWaveformDataset
}

const SELECT = 'h-7 w-full rounded border border-slate-700 bg-[#111a33] px-1 text-[11px]'

/** Preferred channel of a dataset: its processable default, else its first reachable trace. */
export function pickForDataset(dataset: DatabaseWaveformDataset): WaveformPick {
  const preferred = dataset.channels.find(
    (item) => item.channel_name === dataset.default_channel,
  )
  const chosen =
    (preferred?.processable ? preferred : undefined) ??
    dataset.channels.find((item) => item.processable) ??
    preferred ??
    dataset.channels[0]
  return { datasetId: dataset.dataset_id, channel: chosen?.channel_name ?? null }
}

/** First dataset that can actually be processed, falling back to any dataset. */
export function firstDatabasePick(
  wells: DatabaseWaveformWell[],
): WaveformPick | null {
  const datasets = wells.flatMap((well) => well.datasets)
  const usable =
    datasets.find((dataset) => dataset.processable_channels > 0) ?? datasets[0]
  return usable ? pickForDataset(usable) : null
}

/**
 * Well → dataset → channel picker over waveforms already stored in the
 * project database. Mirrors the Scope Oracle's linked entity panels: selecting
 * a well narrows the datasets, and selecting a dataset narrows the channels.
 */
export default function DatabaseWaveformPicker({
  sources,
  error,
  datasetId,
  channel,
  onChange,
}: Props) {
  const entries = useMemo<DatasetEntry[]>(
    () =>
      (sources?.wells ?? []).flatMap((well) =>
        well.datasets.map((dataset) => ({ well, dataset })),
      ),
    [sources],
  )
  const active = entries.find((entry) => entry.dataset.dataset_id === datasetId) ?? null
  const wellId = active?.well.well_id ?? entries[0]?.well.well_id ?? ''
  const datasets = entries.filter((entry) => entry.well.well_id === wellId)
  const channels = active?.dataset.channels ?? []
  const selected = channels.find((item) => item.channel_name === channel) ?? null

  if (error) {
    return (
      <p className="flex items-start gap-1 text-[10px] text-rose-300">
        <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
        {error}
      </p>
    )
  }
  if (!sources) {
    return <p className="text-slate-500">Reading loaded waveforms…</p>
  }
  if (entries.length === 0) {
    return (
      <p className="text-slate-500">
        No waveforms are loaded in this project yet. Load a DLIS, or open the
        file directly.
      </p>
    )
  }

  return (
    <div className="space-y-1.5">
      <label className="flex flex-col gap-0.5">
        <span className="text-[10px] uppercase tracking-wider text-slate-500">Well</span>
        <select
          aria-label="Waveform well"
          className={SELECT}
          value={wellId}
          onChange={(event) => {
            const first = entries.find(
              (entry) => entry.well.well_id === event.target.value,
            )
            if (first) onChange(pickForDataset(first.dataset))
          }}
        >
          {sources.wells.map((well) => (
            <option key={well.well_id} value={well.well_id}>
              {well.well_name}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-0.5">
        <span className="text-[10px] uppercase tracking-wider text-slate-500">Dataset</span>
        <select
          aria-label="Waveform dataset"
          className={SELECT}
          value={datasetId ?? ''}
          onChange={(event) => {
            const entry = entries.find(
              (item) => item.dataset.dataset_id === event.target.value,
            )
            if (entry) onChange(pickForDataset(entry.dataset))
          }}
        >
          {datasets.map((entry) => (
            <option key={entry.dataset.dataset_id} value={entry.dataset.dataset_id}>
              {entry.dataset.dataset_name}
              {entry.dataset.processable_channels === 0 ? ' (no traces)' : ''}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-0.5">
        <span className="text-[10px] uppercase tracking-wider text-slate-500">Channel</span>
        <select
          aria-label="Waveform channel"
          className={SELECT}
          value={channel ?? ''}
          onChange={(event) =>
            onChange({ datasetId: datasetId ?? null, channel: event.target.value || null })
          }
        >
          {channels.map((item) => (
            <option key={item.channel_name} value={item.channel_name}>
              {item.channel_name}
              {item.processable ? '' : ' · not processable'}
            </option>
          ))}
        </select>
      </label>

      {selected ? (
        <div className="space-y-0.5 text-[10px] text-slate-500">
          <div>
            {selected.n_levels} levels
            {selected.shape.length > 0 ? ` · ${selected.shape.join(' × ')}` : ''} ·{' '}
            {selected.value_dtype}
          </div>
          {selected.depth_from !== null && selected.depth_to !== null ? (
            <div>
              {selected.depth_from.toFixed(1)}–{selected.depth_to.toFixed(1)}{' '}
              {sources.unit_system}
            </div>
          ) : null}
          {selected.processable ? null : (
            <p className="flex items-start gap-1 text-amber-400">
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
              {selected.reason}
            </p>
          )}
        </div>
      ) : null}
    </div>
  )
}
