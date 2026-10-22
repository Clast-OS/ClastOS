import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, FileUp, Loader2, Play, RefreshCw, Square, Waves } from 'lucide-react'

import {
  cancelJob,
  decodeArray,
  decodeUint8,
  deleteCache,
  extractCache,
  getCoherenceMap,
  getJob,
  getPicks,
  getProjection,
  getSection,
  getWaveformInfo,
  inspectSource,
  inspectUpload,
  listVaultFiles,
  startRun,
  type CoherenceMapResult,
  type InspectResult,
  type JobStatus,
  type PicksResult,
  type ProjectionResult,
  type SectionResult,
  type VaultFileRow,
  type WaveformInfo,
} from './api'
import HeatmapCanvas from './components/HeatmapCanvas'
import PicksLog from './components/PicksLog'
import WiggleCanvas from './components/WiggleCanvas'
import { readConfig, resolveParams, toBackendParams, type SonicLabConfig, type SonicMode } from './types'

interface SonicLabViewProps {
  documentId: string
  config: unknown
  onConfigChange: (config: unknown) => void
}

type Tab = 'section' | 'map' | 'projection' | 'picks'

const TABS: { id: Tab; label: string }[] = [
  { id: 'section', label: 'Waveforms' },
  { id: 'map', label: 'Coherence map' },
  { id: 'projection', label: 'Projection' },
  { id: 'picks', label: 'Picks' },
]

export default function SonicLabView({ documentId, config: rawConfig, onConfigChange }: SonicLabViewProps) {
  const config = useMemo(() => readConfig(rawConfig), [rawConfig])
  // Depend on the params object, not the whole config: an unrelated config
  // edit must not invalidate the coherence-map request.
  const params = useMemo(() => resolveParams(config), [config.params])

  const [vaultFiles, setVaultFiles] = useState<VaultFileRow[]>([])
  const [inspect, setInspect] = useState<InspectResult | null>(null)
  const [info, setInfo] = useState<WaveformInfo | null>(null)
  const [fileId, setFileId] = useState<string | null>(config.fileId ?? null)
  const [tempId, setTempId] = useState<string | null>(config.tempId ?? null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [tab, setTab] = useState<Tab>('section')
  const [depthIndex, setDepthIndex] = useState(0)
  const [nDepths, setNDepths] = useState(21)
  const [receiver, setReceiver] = useState(6)
  const [view, setView] = useState<'section' | 'gather'>('section')
  const [align, setAlign] = useState(false)

  const [section, setSection] = useState<SectionResult | null>(null)
  const [map, setMap] = useState<CoherenceMapResult | null>(null)
  const [mapMode, setMapMode] = useState<'R' | 'T'>('R')

  const [job, setJob] = useState<JobStatus | null>(null)
  const [projection, setProjection] = useState<ProjectionResult | null>(null)
  const [picks, setPicks] = useState<PicksResult | null>(null)
  const [displayMode, setDisplayMode] = useState<'R' | 'T'>('R')

  const source = useMemo(
    () =>
      tempId
        ? ({ tempId } as const)
        : fileId
          ? ({ vaultFileId: fileId } as const)
          : ({} as const),
    [fileId, tempId],
  )
  const hasSource = Boolean(fileId || tempId)

  const applyInfo = useCallback(
    (next: WaveformInfo) => {
      setInfo(next)
      setDepthIndex((current) => {
        if (current > 0 && current < next.n_levels) return current
        return Math.floor(next.n_levels / 2)
      })
      setReceiver((current) => Math.min(current, next.n_receivers - 1))
      if (next.depth_min_m !== null && next.depth_max_m !== null) {
        setNotice(
          `${next.n_levels} levels · ${next.depth_min_m.toFixed(1)}–${next.depth_max_m.toFixed(1)} m · ${next.waveform_channel}`,
        )
      }
    },
    [],
  )

  const update = useCallback(
    (patch: Partial<SonicLabConfig>) => {
      onConfigChange({ ...config, ...patch })
    },
    [config, onConfigChange],
  )

  // Auto-inspect a freshly selected file so waveform channels and geometry
  // surface without a manual click.
  useEffect(() => {
    if (!hasSource || inspect || busy) return
    let alive = true
    setBusy('inspect')
    setError(null)
    inspectSource(source, config.frame)
      .then((result) => {
        if (!alive) return
        setInspect(result)
        if (result.suggested_frame) update({ frame: result.suggested_frame })
        if (result.suggested_waveform_channel) {
          update({ waveformChannel: result.suggested_waveform_channel })
        }
      })
      .catch((err: Error) => {
        if (alive) setError((err as Error).message)
      })
      .finally(() => {
        if (alive) setBusy(null)
      })
    return () => {
      alive = false
    }
  }, [hasSource, inspect, busy, source, config.frame, update])

  useEffect(() => {
    let alive = true
    listVaultFiles()
      .then((rows) => {
        if (!alive) return
        const dlisRows = rows.filter((row) => row.file_type?.toLowerCase() === 'dlis')
        setVaultFiles(dlisRows)
        // Auto-select the most recently loaded DLIS when none is chosen, so a
        // well that was just loaded surfaces its waveforms without a manual pick.
        if (!fileId && !tempId && dlisRows.length > 0) {
          const first = dlisRows[0].file_id
          setFileId(first)
          update({ fileId: first, tempId: null })
        }
      })
      .catch((err: Error) => {
        if (alive) setError(`Could not list vault files: ${err.message}`)
      })
    return () => {
      alive = false
    }
  }, [])

  // Probe for an existing cache whenever the source changes.
  useEffect(() => {
    if (!hasSource) {
      setInfo(null)
      return
    }
    let alive = true
    setInfo(null)
    setError(null)
    getWaveformInfo(source)
      .then((next) => {
        if (alive) applyInfo(next)
      })
      .catch(() => {
        if (alive) setNotice('No waveform cache yet — inspect the file, then extract.')
      })
    return () => {
      alive = false
    }
  }, [applyInfo, hasSource, source])

  const handleInspect = useCallback(async () => {
    if (!hasSource) return
    setBusy('inspect')
    setError(null)
    try {
      const result = await inspectSource(source, config.frame)
      setInspect(result)
      if (result.suggested_frame) update({ frame: result.suggested_frame })
      if (result.suggested_waveform_channel) {
        update({ waveformChannel: result.suggested_waveform_channel })
      }
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(null)
    }
  }, [config.frame, hasSource, source, update])

  const handleExtract = useCallback(
    async (force = false) => {
      if (!hasSource) return
      setBusy('extract')
      setError(null)
      setNotice('Reading waveforms from the DLIS — a 1 GB file takes about 20 seconds.')
      try {
        const result = await extractCache(source, {
          frame: config.frame ?? '60B',
          waveformChannel: config.waveformChannel ?? 'WFA3_MONO',
          depthChannel: config.depthChannel ?? null,
          force,
        })
        const next = await getWaveformInfo(source)
        applyInfo(next)
        setNotice(
          `Cache ready in ${(result.manifest.extract_seconds ?? 0).toFixed(1)} s · ${result.manifest.n_levels} levels`,
        )
      } catch (err) {
        setError((err as Error).message)
      } finally {
        setBusy(null)
      }
    },
    [applyInfo, config.depthChannel, config.frame, config.waveformChannel, hasSource, source],
  )

  const handleDeleteCache = useCallback(async () => {
    if (!hasSource) return
    setBusy('delete')
    setError(null)
    try {
      await deleteCache(source)
      setInfo(null)
      setSection(null)
      setMap(null)
      setNotice('Cache deleted.')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(null)
    }
  }, [hasSource, source])

  const handleUpload = useCallback(
    async (file: File) => {
      setBusy('upload')
      setError(null)
      try {
        const buffer = await file.arrayBuffer()
        const bytes = new Uint8Array(buffer)
        let binary = ''
        const chunk = 0x8000
        for (let i = 0; i < bytes.length; i += chunk) {
          binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
        }
        const result = await inspectUpload(file.name, btoa(binary))
        setTempId(result.temp_id ?? null)
        setFileId(null)
        update({
          tempId: result.temp_id ?? null,
          fileId: null,
          frame: result.suggested_frame || config.frame,
          waveformChannel: result.suggested_waveform_channel || config.waveformChannel,
        })
        setInspect(result)
        setNotice(`${file.name} uploaded — extract it to analyse.`)
      } catch (err) {
        setError((err as Error).message)
      } finally {
        setBusy(null)
      }
    },
    [config.frame, config.waveformChannel, update],
  )

  // -- display fetches ----------------------------------------------------
  const currentDepth = useMemo(() => {
    if (!info) return null
    return info.depth_min_m === null || info.depth_max_m === null
      ? null
      : info.depth_min_m + ((info.depth_max_m - info.depth_min_m) * depthIndex) / Math.max(1, info.n_levels - 1)
  }, [depthIndex, info])

  useEffect(() => {
    if (!info || !hasSource || tab !== 'section' || currentDepth === null) return
    let alive = true
    const timer = window.setTimeout(() => {
      getSection(source, currentDepth, nDepths, align)
        .then((result) => {
          if (alive) setSection(result)
        })
        .catch((err: Error) => {
          if (alive) setError(err.message)
        })
    }, 220)
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [align, currentDepth, hasSource, info, nDepths, source, tab])

  useEffect(() => {
    if (!info || !hasSource || tab !== 'map' || currentDepth === null) return
    let alive = true
    setMap(null)
    const timer = window.setTimeout(() => {
      getCoherenceMap(source, currentDepth, mapMode, toBackendParams(params))
        .then((result) => {
          if (alive) setMap(result)
        })
        .catch((err: Error) => {
          if (alive) setError(err.message)
        })
    }, 220)
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [currentDepth, hasSource, info, mapMode, params, source, tab])

  // -- runs ---------------------------------------------------------------
  const running = job !== null && (job.status === 'queued' || job.status === 'running')

  useEffect(() => {
    if (!job || (job.status !== 'queued' && job.status !== 'running')) return
    const timer = window.setInterval(() => {
      getJob(job.job_id)
        .then((next) => {
          setJob(next)
          if (next.status === 'done') {
            setNotice(next.summary ? summarise(next) : 'Run complete.')
          } else if (next.status === 'error') {
            setError(next.error ?? 'The run failed.')
          }
        })
        .catch((err: Error) => setError(err.message))
    }, 700)
    return () => window.clearInterval(timer)
  }, [job])

  const handleRun = useCallback(async () => {
    if (!hasSource || !info) return
    setBusy('run')
    setError(null)
    setProjection(null)
    setPicks(null)
    try {
      const result = await startRun(source, {
        mode: config.mode ?? 'RT',
        params: toBackendParams(params),
        wellId: info.well_id,
        writeCurves: Boolean(config.writeCurves && info.well_id),
        datasetName: config.datasetName,
        label: `STC ${config.mode ?? 'RT'} · ${info.file_name}`,
      })
      setNotice(result.message)
      setJob(await getJob(result.job_id))
      setDisplayMode(config.mode === 'T' ? 'T' : 'R')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(null)
    }
  }, [config.datasetName, config.mode, config.writeCurves, hasSource, info, params, source])

  const handleCancel = useCallback(async () => {
    if (!job) return
    try {
      setJob(await cancelJob(job.job_id))
    } catch (err) {
      setError((err as Error).message)
    }
  }, [job])

  // Fetch the heavy payloads only when the run is done and the tab wants them.
  useEffect(() => {
    if (!job || job.status !== 'done') return
    const mode = displayMode
    let alive = true
    if (tab === 'projection' && !projection) {
      getProjection(job.job_id, mode, 800)
        .then((payload) => {
          if (alive) setProjection(payload)
        })
        .catch((err: Error) => {
          if (alive) setError(err.message)
        })
    }
    if (tab === 'picks' && !picks) {
      getPicks(job.job_id, mode)
        .then((payload) => {
          if (alive) setPicks(payload)
        })
        .catch((err: Error) => {
          if (alive) setError(err.message)
        })
    }
    return () => {
      alive = false
    }
  }, [displayMode, job, picks, projection, tab])

  const refreshPayloads = useCallback(() => {
    if (!job || job.status !== 'done') return
    setProjection(null)
    setPicks(null)
  }, [job])

  const sectionTraces = useMemo(() => {
    if (!section) return null
    return decodeArray(section.traces) as Float32Array
  }, [section])
  const sectionShape = useMemo<[number, number, number] | null>(() => {
    if (!section) return null
    const [rows, receivers, samples] = section.traces.shape
    return [rows, receivers, samples]
  }, [section])

  const mapValues = useMemo(() => {
    if (!map) return null
    return decodeArray(map.map) as Float32Array
  }, [map])

  const projectionValues = useMemo(() => {
    if (!projection) return null
    return decodeUint8(projection.values_b64)
  }, [projection])

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#0b1020] text-slate-200" data-document-id={documentId}>
      <header className="flex flex-wrap items-center gap-2 border-b border-slate-800 px-3 py-2">
        <Waves className="h-4 w-4 text-sky-400" />
        <span className="mr-2 text-xs font-semibold tracking-wide text-slate-300">SONIC PROCESSING LAB</span>

        <select
          aria-label="DLIS file"
          className="h-8 max-w-[22rem] rounded border border-slate-700 bg-[#111a33] px-2 text-xs"
          value={tempId ? '__upload__' : (fileId ?? '')}
          onChange={(event) => {
            const value = event.target.value
            if (value === '__upload__') return
            setTempId(null)
            setFileId(value || null)
            setSection(null)
            setMap(null)
            setProjection(null)
            setPicks(null)
            setJob(null)
            update({ fileId: value || null, tempId: null })
          }}
        >
          <option value="">Select a DLIS file…</option>
          {tempId ? <option value="__upload__">Uploaded file</option> : null}
          {vaultFiles.map((row) => (
            <option key={row.file_id} value={row.file_id}>
              {row.file_name}
            </option>
          ))}
        </select>

        <label className="inline-flex h-8 cursor-pointer items-center gap-1 rounded border border-slate-700 px-2 text-xs hover:border-slate-500">
          <FileUp className="h-3.5 w-3.5" />
          Upload
          <input
            type="file"
            accept=".dlis,.DLIS"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) void handleUpload(file)
              event.target.value = ''
            }}
          />
        </label>

        <button
          type="button"
          className="inline-flex h-8 items-center gap-1 rounded border border-slate-700 px-2 text-xs hover:border-slate-500 disabled:opacity-40"
          disabled={!hasSource || busy !== null}
          onClick={() => void handleInspect()}
        >
          {busy === 'inspect' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          Inspect
        </button>
        <button
          type="button"
          className="inline-flex h-8 items-center gap-1 rounded border border-sky-700 bg-sky-900/40 px-2 text-xs hover:border-sky-500 disabled:opacity-40"
          disabled={!hasSource || busy !== null}
          onClick={() => void handleExtract(false)}
        >
          {busy === 'extract' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          Extract waveforms
        </button>
        {info ? (
          <button
            type="button"
            className="h-8 rounded border border-slate-700 px-2 text-xs text-slate-400 hover:border-rose-600 hover:text-rose-300 disabled:opacity-40"
            disabled={busy !== null}
            onClick={() => void handleDeleteCache()}
            title="Delete the cached waveforms for this source"
          >
            Clear cache
          </button>
        ) : null}

        <span className="ml-auto flex items-center gap-2">
          <select
            aria-label="STC mode"
            className="h-8 rounded border border-slate-700 bg-[#111a33] px-2 text-xs"
            value={config.mode ?? 'RT'}
            onChange={(event) => update({ mode: event.target.value as SonicMode })}
          >
            <option value="RT">Receiver + transmitter</option>
            <option value="R">Receiver only</option>
            <option value="T">Transmitter only</option>
          </select>
          {running ? (
            <button
              type="button"
              className="inline-flex h-8 items-center gap-1 rounded border border-amber-600 px-2 text-xs text-amber-300"
              onClick={() => void handleCancel()}
            >
              <Square className="h-3 w-3" /> Cancel
            </button>
          ) : (
            <button
              type="button"
              className="inline-flex h-8 items-center gap-1 rounded bg-sky-600 px-3 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-40"
              disabled={!info || busy !== null}
              onClick={() => void handleRun()}
            >
              <Play className="h-3.5 w-3.5" /> Run STC
            </button>
          )}
        </span>
      </header>

      {error ? (
        <div className="flex items-start gap-2 border-b border-rose-900 bg-rose-950/60 px-3 py-1.5 text-[11px] text-rose-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="flex-1">{error}</span>
          <button type="button" className="text-rose-300 hover:text-white" onClick={() => setError(null)}>
            dismiss
          </button>
        </div>
      ) : null}
      {notice && !error ? (
        <div className="border-b border-slate-800 bg-[#0e1730] px-3 py-1 text-[11px] text-slate-400">{notice}</div>
      ) : null}

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-60 shrink-0 flex-col gap-3 overflow-y-auto border-r border-slate-800 p-3 text-[11px]">
          <Section title="Source">
            {inspect ? (
              <div className="space-y-1 text-slate-400">
                <div className="truncate text-slate-300">{inspect.file_name}</div>
                <div>{inspect.frames.length} frames · LF {inspect.logical_file_index + 1}</div>
                <div className="truncate">frame {config.frame}</div>
                <div className="truncate">channel {config.waveformChannel}</div>
                <div className="truncate">well {inspect.well_name || '—'}</div>
                {inspect.suggested_geometry ? (
                  <div>
                    {inspect.suggested_geometry.n_receivers} rx × {inspect.suggested_geometry.n_samples} samples
                  </div>
                ) : (
                  <div className="text-amber-400">No multi-sample channel found in this frame.</div>
                )}
              </div>
            ) : (
              <p className="text-slate-500">Inspect the file to confirm the frame and waveform channel.</p>
            )}
          </Section>

          <Section title="Depth">
            {info ? (
              <>
                <div className="flex items-center justify-between text-slate-400">
                  <span>{currentDepth?.toFixed(2) ?? '—'} m</span>
                  <span>
                    {depthIndex + 1}/{info.n_levels}
                  </span>
                </div>
                <input
                  type="range"
                  className="w-full accent-sky-500"
                  min={0}
                  max={Math.max(0, info.n_levels - 1)}
                  value={depthIndex}
                  onChange={(event) => setDepthIndex(Number(event.target.value))}
                />
                <label className="mt-1 flex items-center justify-between gap-2 text-slate-400">
                  <span>Neighbours</span>
                  <select
                    className="h-7 rounded border border-slate-700 bg-[#111a33] px-1"
                    value={nDepths}
                    onChange={(event) => setNDepths(Number(event.target.value))}
                  >
                    {[11, 21, 51, 101].map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="mt-1 flex items-center justify-between gap-2 text-slate-400">
                  <span>Receiver</span>
                  <select
                    className="h-7 rounded border border-slate-700 bg-[#111a33] px-1"
                    value={receiver}
                    onChange={(event) => setReceiver(Number(event.target.value))}
                  >
                    {Array.from({ length: info.n_receivers }, (_, index) => (
                      <option key={index} value={index}>
                        R{index + 1}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="mt-2 flex items-center gap-2 text-slate-400">
                  <input
                    type="checkbox"
                    className="accent-sky-500"
                    checked={align}
                    onChange={(event) => setAlign(event.target.checked)}
                  />
                  Align on first break
                </label>
              </>
            ) : (
              <p className="text-slate-500">Extract waveforms first.</p>
            )}
          </Section>

          <Section title="STC parameters">
            <NumberField
              label="Coherence"
              value={params.cohThr}
              step={0.05}
              min={0}
              max={1}
              onChange={(value) => update({ params: { ...config.params, cohThr: value } })}
            />
            <NumberField
              label="P band lo"
              value={params.pMin}
              step={5}
              min={20}
              max={400}
              onChange={(value) => update({ params: { ...config.params, pMin: value } })}
            />
            <NumberField
              label="P band hi"
              value={params.pMax}
              step={5}
              min={40}
              max={800}
              onChange={(value) => update({ params: { ...config.params, pMax: value } })}
            />
            <NumberField
              label="S band lo"
              value={params.sMin}
              step={10}
              min={60}
              max={800}
              onChange={(value) => update({ params: { ...config.params, sMin: value } })}
            />
            <NumberField
              label="S band hi"
              value={params.sMax}
              step={10}
              min={80}
              max={1200}
              onChange={(value) => update({ params: { ...config.params, sMax: value } })}
            />
            <NumberField
              label="Window (us)"
              value={params.winUs}
              step={10}
              min={120}
              max={800}
              onChange={(value) => update({ params: { ...config.params, winUs: value } })}
            />
          </Section>

          <Section title="Output">
            <label className="flex items-center gap-2 text-slate-400">
              <input
                type="checkbox"
                className="accent-sky-500"
                checked={Boolean(config.writeCurves)}
                onChange={(event) => update({ writeCurves: event.target.checked })}
              />
              Write STC curves to the project
            </label>
            <div className="mt-1 truncate text-slate-500">
              {info?.well_id ? `well ${info.well_id}` : 'no well assigned'}
            </div>
            <input
              className="mt-1 h-7 w-full rounded border border-slate-700 bg-[#111a33] px-2 text-[11px]"
              value={config.datasetName ?? ''}
              placeholder="Dataset name"
              onChange={(event) => update({ datasetName: event.target.value })}
            />
          </Section>

          {job ? <RunSummary job={job} onRefresh={refreshPayloads} /> : null}
        </aside>

        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-1 border-b border-slate-800 px-2 py-1">
            {TABS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`rounded px-2 py-1 text-[11px] ${
                  tab === entry.id
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                }`}
                onClick={() => setTab(entry.id)}
              >
                {entry.label}
              </button>
            ))}
            {tab === 'section' ? (
              <span className="ml-2 flex items-center gap-1 text-[11px] text-slate-400">
                <button
                  type="button"
                  className={`rounded px-1.5 py-0.5 ${view === 'section' ? 'bg-slate-800' : ''}`}
                  onClick={() => setView('section')}
                >
                  Section
                </button>
                <button
                  type="button"
                  className={`rounded px-1.5 py-0.5 ${view === 'gather' ? 'bg-slate-800' : ''}`}
                  onClick={() => setView('gather')}
                >
                  Gather
                </button>
              </span>
            ) : null}
            {tab === 'map' || tab === 'projection' || tab === 'picks' ? (
              <span className="ml-auto flex items-center gap-2 text-[11px] text-slate-400">
                {busy === 'run' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                <span>{job?.message ?? ''}</span>
                <select
                  className="h-7 rounded border border-slate-700 bg-[#111a33] px-1"
                  value={displayMode}
                  onChange={(event) => {
                    setDisplayMode(event.target.value as 'R' | 'T')
                    setProjection(null)
                    setPicks(null)
                  }}
                >
                  <option value="R">Receiver</option>
                  <option value="T">Transmitter</option>
                </select>
                {job?.status === 'done' ? (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded border border-slate-700 px-1.5 py-0.5 hover:border-slate-500"
                    onClick={refreshPayloads}
                  >
                    <RefreshCw className="h-3 w-3" /> reload
                  </button>
                ) : null}
              </span>
            ) : (
              <span className="ml-auto text-[11px] text-slate-500">
                {info ? `${info.depth_min_m?.toFixed(1)}–${info.depth_max_m?.toFixed(1)} m` : ''}
              </span>
            )}
          </div>

          <div className="relative min-h-0 flex-1">
            {tab === 'section' ? (
              <WiggleCanvas
                traces={sectionTraces}
                shape={sectionShape}
                receiver={receiver}
                view={view}
                depthLabel="depth (m) →"
                timeLabel={section ? `time · dt ${section.dt_us.toFixed(1)} us` : 'time'}
              />
            ) : null}
            {tab === 'map' ? (
              <div className="flex h-full flex-col">
                <div className="flex items-center gap-2 border-b border-slate-800 px-2 py-1 text-[11px] text-slate-400">
                  <span>Mode</span>
                  {(['R', 'T'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      className={`rounded px-1.5 py-0.5 ${
                        mapMode === mode ? 'bg-slate-800 text-slate-100' : ''
                      }`}
                      onClick={() => setMapMode(mode)}
                    >
                      {mode === 'R' ? 'Receiver' : 'Transmitter'}
                    </button>
                  ))}
                  {map ? <span className="ml-auto">{map.depth_m.toFixed(2)} m</span> : null}
                </div>
                <div className="min-h-0 flex-1">
                  <HeatmapCanvas
                    values={mapValues}
                    rows={map?.times.length ?? 0}
                    columns={map?.slowness.length ?? 0}
                    xValues={map?.slowness ?? null}
                    yValues={map?.times ?? null}
                    xLabel="slowness (us/ft)"
                    yLabel="time (us)"
                    variant="coherence"
                  />
                </div>
              </div>
            ) : null}
            {tab === 'projection' ? (
              <HeatmapCanvas
                values={projectionValues}
                rows={projection?.shape[0] ?? 0}
                columns={projection?.shape[1] ?? 0}
                xValues={projection?.slowness ?? null}
                yValues={projection?.depth_m ?? null}
                xLabel="slowness (us/ft)"
                yLabel="depth (m)"
                variant="projection"
              />
            ) : null}
            {tab === 'picks' ? <PicksLog picks={picks} mode={displayMode} /> : null}

            {!info && tab !== 'picks' ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="rounded border border-slate-800 bg-[#0b1020]/90 px-4 py-3 text-center text-xs text-slate-400">
                  Select a DLIS, inspect it, then extract waveforms.
                </div>
              </div>
            ) : null}
          </div>
        </main>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded border border-slate-800 bg-[#0e1730] p-2">
      <h3 className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">{title}</h3>
      {children}
    </section>
  )
}

function NumberField({
  label,
  value,
  onChange,
  step,
  min,
  max,
}: {
  label: string
  value: number
  onChange: (value: number) => void
  step: number
  min: number
  max: number
}) {
  return (
    <label className="mb-1 flex items-center justify-between gap-2 text-slate-400">
      <span className="truncate">{label}</span>
      <input
        type="number"
        className="h-7 w-20 rounded border border-slate-700 bg-[#111a33] px-1 text-right font-mono"
        value={value}
        step={step}
        min={min}
        max={max}
        onChange={(event) => {
          const next = Number(event.target.value)
          if (Number.isFinite(next)) onChange(next)
        }}
      />
    </label>
  )
}

function RunSummary({ job, onRefresh }: { job: JobStatus; onRefresh: () => void }) {
  const summary = job.summary
  const modes = summary ? Object.entries(summary.modes) : []
  return (
    <Section title="Run">
      <div className="space-y-1 text-slate-400">
        <div className="flex items-center justify-between">
          <span className="truncate text-slate-300">{job.label || job.mode}</span>
          <span
            className={`rounded px-1 text-[10px] ${
              job.status === 'done'
                ? 'bg-emerald-900/60 text-emerald-300'
                : job.status === 'error'
                  ? 'bg-rose-900/60 text-rose-300'
                  : job.status === 'cancelled'
                    ? 'bg-amber-900/60 text-amber-300'
                    : 'bg-sky-900/60 text-sky-300'
            }`}
          >
            {job.status}
          </span>
        </div>
        <div className="h-1 w-full overflow-hidden rounded bg-slate-800">
          <div
            className="h-full bg-sky-500 transition-[width]"
            style={{ width: `${Math.round(job.progress * 100)}%` }}
          />
        </div>
        <div className="flex justify-between">
          <span>{Math.round(job.progress * 100)}%</span>
          <span>{job.elapsed_s !== null ? `${job.elapsed_s.toFixed(1)} s` : ''}</span>
        </div>
        {modes.map(([mode, block]) => (
          <div key={mode} className="rounded bg-[#111a33] px-2 py-1">
            <div className="text-slate-300">{block.label}</div>
            <div className="flex justify-between">
              <span>P picks</span>
              <span className="font-mono text-sky-300">
                {block.p_accepted} · {block.p_median_us_ft?.toFixed(1) ?? '—'} us/ft
              </span>
            </div>
            <div className="flex justify-between">
              <span>S picks</span>
              <span className="font-mono text-emerald-300">
                {block.s_accepted} · {block.s_median_us_ft?.toFixed(1) ?? '—'}
              </span>
            </div>
          </div>
        ))}
        {summary?.rt_agreement ? (
          <div className="flex justify-between">
            <span>RT within {summary.rt_agreement.tolerance_us_ft} us/ft</span>
            <span className="font-mono">
              {summary.rt_agreement.within_tolerance}/{summary.rt_agreement.compared}
            </span>
          </div>
        ) : null}
        {summary?.vendor
          ? Object.entries(summary.vendor).map(([name, stats]) => (
              <div key={name} className="flex justify-between text-slate-500">
                <span className="truncate">{name}</span>
                <span className="font-mono">
                  {stats.median_bias_us_ft > 0 ? '+' : ''}
                  {stats.median_bias_us_ft.toFixed(1)}
                </span>
              </div>
            ))
          : null}
        {job.curves.length > 0 ? (
          <button
            type="button"
            className="mt-1 w-full rounded border border-slate-700 px-1 py-0.5 text-[10px] hover:border-slate-500"
            onClick={onRefresh}
          >
            {job.curves.length} curves written
          </button>
        ) : null}
      </div>
    </Section>
  )
}

function summarise(job: JobStatus): string {
  const modes = job.summary ? Object.entries(job.summary.modes) : []
  if (modes.length === 0) return 'Run complete.'
  return modes
    .map(([mode, block]) => `${mode}: P ${block.p_accepted}${block.s_accepted ? ` · S ${block.s_accepted}` : ''}`)
    .join('  |  ')
}
