import { useEffect, useState } from 'react'

import { listVaultFiles, type VaultFileRow } from './api'
import { readConfig, type SonicLabConfig, type SonicMode } from './types'

interface SonicLabPropertiesProps {
  documentId: string
  config: unknown
  onConfigChange: (config: unknown) => void
}

/** Right-rail properties: source binding and display defaults. */
export default function SonicLabProperties({ config: rawConfig, onConfigChange }: SonicLabPropertiesProps) {
  const config = readConfig(rawConfig)
  const [files, setFiles] = useState<VaultFileRow[]>([])

  useEffect(() => {
    let alive = true
    listVaultFiles()
      .then((rows) => {
        if (alive) setFiles(rows.filter((row) => row.file_type?.toLowerCase() === 'dlis'))
      })
      .catch(() => {
        if (alive) setFiles([])
      })
    return () => {
      alive = false
    }
  }, [])

  const update = (patch: Partial<SonicLabConfig>) => onConfigChange({ ...config, ...patch })

  return (
    <div className="flex flex-col gap-3 p-3 text-xs">
      <label className="flex flex-col gap-1">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Vault DLIS</span>
        <select
          className="h-8 rounded border border-slate-700 bg-[#111a33] px-2"
          value={config.fileId ?? ''}
          onChange={(event) => update({ fileId: event.target.value || null, tempId: null })}
        >
          <option value="">None</option>
          {files.map((row) => (
            <option key={row.file_id} value={row.file_id}>
              {row.file_name}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Frame</span>
        <input
          className="h-8 rounded border border-slate-700 bg-[#111a33] px-2 font-mono"
          value={config.frame ?? ''}
          placeholder="60B"
          onChange={(event) => update({ frame: event.target.value })}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Waveform channel</span>
        <input
          className="h-8 rounded border border-slate-700 bg-[#111a33] px-2 font-mono"
          value={config.waveformChannel ?? ''}
          placeholder="WFA3_MONO"
          onChange={(event) => update({ waveformChannel: event.target.value })}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Depth channel</span>
        <input
          className="h-8 rounded border border-slate-700 bg-[#111a33] px-2 font-mono"
          value={config.depthChannel ?? ''}
          placeholder="auto"
          onChange={(event) => update({ depthChannel: event.target.value || null })}
        />
      </label>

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
