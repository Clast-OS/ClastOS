import { useEffect, useState } from 'react'

import { listDatabaseWaveforms, type DatabaseWaveformSources } from './api'
import DatabaseWaveformPicker, { type WaveformPick } from './components/DatabaseWaveformPicker'
import { readConfig, type SonicLabConfig, type SonicMode } from './types'

interface SonicLabPropertiesProps {
  documentId: string
  config: unknown
  onConfigChange: (config: unknown) => void
}

/** Right-rail properties: source binding and display defaults. */
export default function SonicLabProperties({ config: rawConfig, onConfigChange }: SonicLabPropertiesProps) {
  const config = readConfig(rawConfig)
  const [database, setDatabase] = useState<DatabaseWaveformSources | null>(null)
  const [databaseError, setDatabaseError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    listDatabaseWaveforms()
      .then((payload) => {
        if (alive) setDatabase(payload)
      })
      .catch((err: Error) => {
        if (alive) setDatabaseError(`Could not list loaded waveforms: ${err.message}`)
      })
    return () => {
      alive = false
    }
  }, [])

  const update = (patch: Partial<SonicLabConfig>) => onConfigChange({ ...config, ...patch })
  const handlePick = (pick: WaveformPick) =>
    update({
      sourceKind: 'database',
      datasetId: pick.datasetId,
      waveformChannel: pick.channel ?? config.waveformChannel,
    })

  return (
    <div className="flex flex-col gap-3 p-3 text-xs">
      <DatabaseWaveformPicker
        sources={database}
        error={databaseError}
        datasetId={config.datasetId ?? null}
        channel={config.waveformChannel ?? null}
        onChange={handlePick}
      />

      <label className="flex flex-col gap-1">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Default mode</span>
        <select
          className="h-8 rounded border border-slate-700 bg-[#111a33] px-2"
          value={config.mode ?? 'RT'}
          onChange={(event) => update({ mode: event.target.value as SonicMode })}
        >
          <option value="RT">Receiver + transmitter</option>
          <option value="R">Receiver only</option>
          <option value="T">Transmitter only</option>
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Dataset name</span>
        <input
          className="h-8 rounded border border-slate-700 bg-[#111a33] px-2"
          value={config.datasetName ?? ''}
          onChange={(event) => update({ datasetName: event.target.value })}
        />
      </label>

      <p className="text-[11px] leading-relaxed text-slate-500">
        STC runs on the backend and writes versioned <span className="font-mono">STC_*</span> curves when a well is
        assigned. Vendor DTCO/DTSM never seeds a pick; it is comparison only.
      </p>
    </div>
  )
}