import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Play, Square, Waves } from 'lucide-react'

import {
  cancelJob,
  decodeArray,
  getCoherenceMap,
  getJob,
  getPicks,
  getProjection,
  getSection,
  getVendor,
  getWaveformInfo,
  listDatabaseWaveforms,
  startRun,
  type CoherenceMapResult,
  type DatabaseWaveformSources,
  type JobStatus,
  type PicksResult,
  type ProjectionResult,
  type SectionResult,
  type SourceRef,
  type VendorResult,
  type WaveformInfo,
} from './api'
import DatabaseWaveformPicker, { firstDatabasePick, type WaveformPick } from './components/DatabaseWaveformPicker'
import HeatmapCanvas from './components/HeatmapCanvas'
import ProjectionPanel from './components/ProjectionPanel'
import SonicControlPanel from './components/SonicControlPanel'
import SonicLogTrack from './components/SonicLogTrack'
import WiggleCanvas from './components/WiggleCanvas'
import {
  availableModes,
  pickAtDepth,
  vendorReferences,
  type DepthPicks,
} from './sonicDisplay'
import {
  readConfig,
  resolveParams,
  toBackendParams,
  type SonicLabConfig,
  type SonicMode,
  type StcParamKey,
} from './types'

interface SonicLabViewProps {
  documentId: string
  config: unknown
  onConfigChange: (config: unknown) => void
}

interface RunPayloads {
  projection: Record<'R' | 'T', ProjectionResult | null>
  picks: Record<'R' | 'T', PicksResult | null>
  errors: Partial<Record<'R' | 'T', string>>
}

const EMPTY_RUN: RunPayloads = {
  projection: { R: null, T: null },
  picks: { R: null, T: null },
  errors: {},
}

const EMPTY_MAPS: Record<'R' | 'T', CoherenceMapResult | null> = { R: null, T: null }

export default function SonicLabView({ documentId, config: rawConfig, onConfigChange }: SonicLabViewProps) {
  const config = useMemo(() => readConfig(rawConfig), [rawConfig])
  const persistedParams = useMemo(() => resolveParams(config), [config])
  // Plot-document updates may return on a later render. Keep the selected
  // Figure 54/55 aperture locally authoritative until that round-trip has
  // caught up, so the control, maps, and run payload cannot disagree.
  const [pendingNrsa, setPendingNrsa] = useState<number | null>(null)
  useEffect(() => {
    if (pendingNrsa !== null && persistedParams.nrsa === pendingNrsa) setPendingNrsa(null)
  }, [pendingNrsa, persistedParams.nrsa])
  const params = useMemo(
    () =>
      pendingNrsa === null
        ? persistedParams
        : { ...persistedParams, nrsa: pendingNrsa, nshots: pendingNrsa },
    [pendingNrsa, persistedParams],
  )
  const backendParams = useMemo(() => toBackendParams(params), [params])
  const paramsKey = useMemo(() => JSON.stringify(backendParams), [backendParams])
  const configRef = useRef(config)
  configRef.current = config

  const [database, setDatabase] = useState<DatabaseWaveformSources | null>(null)
  const [databaseError, setDatabaseError] = useState<string | null>(null)
  const [info, setInfo] = useState<WaveformInfo | null>(null)
  const datasetId = config.datasetId ?? null
  const jobId = config.jobId ?? null
  const reconnectedJobId = useRef<string | null>(null)

  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [depthIndex, setDepthIndex] = useState(0)
  const [section, setSection] = useState<SectionResult | null>(null)
  const [maps, setMaps] = useState<Record<'R' | 'T', CoherenceMapResult | null>>(EMPTY_MAPS)
  // A map is only meaningful for one exact source, depth, and STC parameter
  // set. Keep that identity with the payload so an older level can never be
  // rendered while a newly selected level is calculating.
  const [mapsKey, setMapsKey] = useState<string | null>(null)
  const [mapErrors, setMapErrors] = useState<Partial<Record<'R' | 'T', string>>>({})
  const [vendor, setVendor] = useState<VendorResult | null>(null)
  const [projectionMode, setProjectionMode] = useState<'R' | 'T'>('R')

  const [job, setJob] = useState<JobStatus | null>(null)
  const [runData, setRunData] = useState<RunPayloads>(EMPTY_RUN)
  const [runDataLoading, setRunDataLoading] = useState(false)
  const [payloadVersion, setPayloadVersion] = useState(0)
  const lastRunVersion = useRef(0)
  const [runSignature, setRunSignature] = useState<string | null>(null)

  const source = useMemo<SourceRef>(
    () =>
      datasetId
        ? { datasetId, waveformChannel: config.waveformChannel ?? null }
        : {},
    [config.waveformChannel, datasetId],
  )
  const hasSource = Boolean(datasetId)

  const applyInfo = useCallback(
    (next: WaveformInfo) => {
      setInfo(next)
      setDepthIndex((current) => {
        if (current > 0 && current < next.n_levels) return current
        return Math.floor(next.n_levels / 2)
      })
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
      onConfigChange({ ...configRef.current, ...patch })
    },
    [onConfigChange],
  )

  const resetAnalysis = useCallback(() => {
    setSection(null)
    setMaps(EMPTY_MAPS)
    setMapsKey(null)
    setMapErrors({})
    setVendor(null)
    setRunData(EMPTY_RUN)
    setRunDataLoading(false)
    setRunSignature(null)
    setJob(null)
    setError(null)
  }, [])

  const cancelActiveRun = useCallback(() => {
    if (job && (job.status === 'queued' || job.status === 'running')) {
      void cancelJob(job.job_id).catch(() => undefined)
    }
  }, [job])

  const applyPick = useCallback(
    (pick: WaveformPick) => {
      cancelActiveRun()
      setInfo(null)
      setBusy(null)
      resetAnalysis()
      update({
        datasetId: pick.datasetId,
        waveformChannel: pick.channel ?? config.waveformChannel,
      })
    },
    [cancelActiveRun, config.waveformChannel, resetAnalysis, update],
  )


  // The source identity is derived from config, so edits made in the right
  // properties rail invalidate the same local payloads as the header controls.
  const sourceIdentity = `database:${datasetId ?? ''}:${config.waveformChannel ?? ''}`
  const lastSourceIdentity = useRef(sourceIdentity)
  const sourceIdentityRef = useRef(sourceIdentity)
  sourceIdentityRef.current = sourceIdentity
  useEffect(() => {
    if (lastSourceIdentity.current === sourceIdentity) return
    lastSourceIdentity.current = sourceIdentity
    setInfo(null)
    setBusy(null)
    resetAnalysis()
    reconnectedJobId.current = null
    update({ jobId: null, runSignature: null })
  }, [datasetId, sourceIdentity])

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

  useEffect(() => {
    if (datasetId || !database) return
    const pick = firstDatabasePick(database.wells)
    if (pick) applyPick(pick)
  }, [applyPick, database, datasetId])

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
      .catch((err: Error) => {
        if (!alive) return
        setError(err.message)
      })
    return () => {
      alive = false
    }
  }, [applyInfo, hasSource, source])

  const currentDepth = useMemo(() => {
    if (!info) return null
    return info.depth_min_m === null || info.depth_max_m === null
      ? null
      : info.depth_min_m + ((info.depth_max_m - info.depth_min_m) * depthIndex) / Math.max(1, info.n_levels - 1)
  }, [depthIndex, info])
  const coherenceMapKey = `${sourceIdentity}|${currentDepth ?? ''}|${paramsKey}`

  const handleSeekDepth = useCallback(
    (depth: number) => {
      if (!info || info.depth_min_m === null || info.depth_max_m === null) return
      const fraction = (depth - info.depth_min_m) / Math.max(1e-9, info.depth_max_m - info.depth_min_m)
      setDepthIndex(Math.max(0, Math.min(info.n_levels - 1, Math.round(fraction * (info.n_levels - 1)))))
    },
    [info],
  )

  const handleParam = useCallback(
    (key: StcParamKey, value: number) => {
      update({ params: { ...configRef.current.params, [key]: value } })
    },
    [update],
  )

  const handleStackLevels = useCallback(
    (value: number) => {
      // Figure 54/55 use the same physical aperture: NRSA receiver positions
      // for R and NRSA transmitter positions for T. Keep nshots in step only
      // so older saved documents remain self-describing; computation uses
      // NRSA for both modes.
      setPendingNrsa(value)
      update({ params: { ...configRef.current.params, nrsa: value, nshots: value } })
    },
    [update],
  )

  const handleReset = useCallback(() => {
    update({ params: {}, panelGamma: 1.8 })
  }, [update])

  // Selected gather (one depth, all receivers).
  useEffect(() => {
    if (!info || !hasSource || currentDepth === null) return
    let alive = true
    const timer = window.setTimeout(() => {
      getSection(source, currentDepth, 1)
        .then((result) => {
          if (alive) setSection(result)
        })
        .catch((err: Error) => {
          if (alive) setError(err.message)
        })
    }, 80)
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [currentDepth, hasSource, info, source])

  // Both R and T coherence maps are needed at the selected depth. The fetch
  // keys off paramsKey (the actual backend parameter set) so parameter edits
  // refetch the maps, while display-only config changes (gamma, dataset name)
  // do not trigger compute churn. Rapid picks coalesce in the debounce.
  useEffect(() => {
    if (!info || !hasSource || currentDepth === null) return
    let alive = true
    const requestKey = coherenceMapKey
    // Do not leave a map from another level on screen during the debounce or
    // while the new request is in flight. A blank panel is unambiguous; a
    // stale map is not.
    setMaps(EMPTY_MAPS)
    setMapsKey(null)
    setMapErrors({})
    const timer = window.setTimeout(() => {
      Promise.allSettled([
        getCoherenceMap(source, currentDepth, 'R', backendParams),
        getCoherenceMap(source, currentDepth, 'T', backendParams),
      ]).then(([r, t]) => {
        if (!alive) return
        setMaps({
          R: r.status === 'fulfilled' ? r.value : null,
          T: t.status === 'fulfilled' ? t.value : null,
        })
        setMapsKey(requestKey)
        setMapErrors({
          ...(r.status === 'rejected' ? { R: plainError(r.reason) } : {}),
          ...(t.status === 'rejected' ? { T: plainError(t.reason) } : {}),
        })
      })
    }, 180)
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [coherenceMapKey, currentDepth, hasSource, info, paramsKey, source])

  // Vendor DTCO/DTSM are reference overlays only; never picks.
  useEffect(() => {
    if (!info || !hasSource || info.vendor_channels.length === 0) {
      setVendor(null)
      return
    }
    let alive = true
    getVendor(source)
      .then((payload) => {
        if (alive) setVendor(payload)
      })
      .catch(() => {
        if (alive) setVendor(null)
      })
    return () => {
      alive = false
    }
  }, [hasSource, info, source])

  // -- runs ---------------------------------------------------------------
  const running = job !== null && (job.status === 'queued' || job.status === 'running')

  useEffect(() => {
    if (!job || (job.status !== 'queued' && job.status !== 'running')) return
    let alive = true
    const timer = window.setInterval(() => {
      getJob(job.job_id)
        .then((next) => {
          if (!alive) return
          setJob(next)
          if (next.status === 'done') {
            setNotice(next.summary ? summarise(next) : 'Run complete.')
          } else if (next.status === 'error') {
            setRunDataLoading(false)
            setError(next.error ?? 'The run failed.')
          } else if (next.status === 'cancelled') {
            setRunDataLoading(false)
            setNotice(next.message || 'Run cancelled.')
          }
        })
        .catch((err: Error) => {
          if (alive) setError(err.message)
        })
    }, 1000)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [job])

  const handleRun = useCallback(async () => {
    if (!hasSource || !info) return
    const requestKey = sourceIdentityRef.current
    setBusy('run')
    setError(null)
    setRunData(EMPTY_RUN)
    setRunDataLoading(true)
    try {
      const result = await startRun(source, {
        mode: config.mode ?? 'RT',
        params: backendParams,
        wellId: info.well_id,
        writeCurves: Boolean(config.writeCurves && info.well_id),
        datasetName: config.datasetName,
        label: `STC ${config.mode ?? 'RT'} · ${info.file_name}`,
      })
      if (sourceIdentityRef.current !== requestKey) {
        void cancelJob(result.job_id).catch(() => undefined)
        return
      }
      setNotice(result.message)
      setRunSignature(`${paramsKey}|${config.mode ?? 'RT'}`)
      const next = await getJob(result.job_id)
      if (sourceIdentityRef.current !== requestKey) {
        void cancelJob(result.job_id).catch(() => undefined)
        return
      }
      setJob(next)
      if (sourceIdentityRef.current === requestKey) {
        update({ jobId: result.job_id, runSignature: `${paramsKey}|${config.mode ?? 'RT'}` })
      }
      if (next.status === 'done') {
        setNotice(next.summary ? summarise(next) : 'Run complete.')
      } else if (next.status === 'error') {
        setRunDataLoading(false)
        setError(next.error ?? 'The run failed.')
      } else if (next.status === 'cancelled') {
        setRunDataLoading(false)
        setNotice(next.message || 'Run cancelled.')
      }
    } catch (err) {
      if (sourceIdentityRef.current === requestKey) setError((err as Error).message)
    } finally {
      if (sourceIdentityRef.current === requestKey) {
        setRunDataLoading(false)
        setBusy(null)
      }
    }
  }, [backendParams, config.datasetName, config.mode, config.writeCurves, hasSource, info, params, paramsKey, source])


  // Reconnect to a persisted job after the lab is remounted, so completed
  // runs do not have to be repeated.
  useEffect(() => {
    if (!hasSource || !jobId || reconnectedJobId.current === jobId) return
    reconnectedJobId.current = jobId
    let alive = true
    getJob(jobId)
      .then((next) => {
        if (!alive) return
        setJob(next)
        if (next.status === 'done') setNotice(next.summary ? summarise(next) : 'Run complete.')
      })
      .catch((err) => {
        if (!alive) return
        reconnectedJobId.current = null
        setJob(null)
        setRunData(EMPTY_RUN)
        setRunDataLoading(false)
        if (err instanceof Error && 'status' in err && (err as { status?: number }).status === 404) {
          update({ jobId: null, runSignature: null })
        } else {
          setError(err instanceof Error ? err.message : 'Could not restore the previous run.')
        }
      })
    return () => {
      alive = false
    }
  }, [hasSource, jobId])

  useEffect(() => {
    if (!jobId) {
      setJob(null)
      setRunData(EMPTY_RUN)
      setRunDataLoading(false)
    }
  }, [jobId])

  const handleCancel = useCallback(async () => {
    if (!job) return
    try {
      const next = await cancelJob(job.job_id)
      setJob(next)
      setRunDataLoading(false)
      setNotice(
        next.status === 'done'
          ? next.summary
            ? summarise(next)
            : 'Run complete.'
          : next.message || 'Run cancelled.',
      )
    } catch (err) {
      setError((err as Error).message)
    }
  }, [job])

  // One payload fetch per finished run: both modes, projection and picks.
  useEffect(() => {
    if (!job || !job.has_run) return
    if (job.run_version === lastRunVersion.current && job.status !== 'done') return
    lastRunVersion.current = job.run_version
    const modes = availableModes(job.summary?.modes, job.mode)
    if (modes.length === 0) {
      setRunDataLoading(false)
      return
    }
    let alive = true
    setRunDataLoading(true)
    setRunData((current) => ({ ...current, errors: {} }))

    // Fetch picks first so detected peak slownesses can be drawn before the
    // heavier projection images arrive.
    void Promise.allSettled(modes.map((mode) => getPicks(job.job_id, mode))).then((pickResults) => {
      if (!alive) return
      setRunData((current) => {
        const picks = { ...current.picks }
        const errors = { ...current.errors }
        pickResults.forEach((result, index) => {
          const mode = modes[index]
          if (result.status === 'fulfilled') picks[mode] = result.value
          else if (!errors[mode]) errors[mode] = plainError(result.reason)
        })
        return { ...current, picks, errors }
      })
    })

    Promise.allSettled(modes.map((mode) => getProjection(job.job_id, mode, 2000))).then((projectionResults) => {
      if (!alive) return
      setRunData((current) => {
        const projection = { ...current.projection }
        const errors = { ...current.errors }
        projectionResults.forEach((result, index) => {
          const mode = modes[index]
          if (result.status === 'fulfilled') projection[mode] = result.value
          else if (!errors[mode]) errors[mode] = plainError(result.reason)
        })
        return { ...current, projection, errors }
      })
      setRunDataLoading(false)
    })

    return () => {
      alive = false
    }
  }, [job, payloadVersion])

  // -- display payloads ---------------------------------------------------
  const sectionTraces = useMemo(() => {
    if (!section) return null
    return decodeArray(section.traces) as Float32Array
  }, [section])
  const sectionShape = useMemo<[number, number, number] | null>(() => {
    if (!section) return null
    const [rows, receivers, samples] = section.traces.shape
    return [rows, receivers, samples]
  }, [section])

  const currentMaps = mapsKey === coherenceMapKey ? maps : EMPTY_MAPS
  const mapValues = useMemo(
    () => ({
      R: currentMaps.R ? (decodeArray(currentMaps.R.map) as Float32Array) : null,
      T: currentMaps.T ? (decodeArray(currentMaps.T.map) as Float32Array) : null,
    }),
    [currentMaps],
  )

  const depthPicks: Record<'R' | 'T', DepthPicks> = useMemo(
    () => ({
      R: pickAtDepth(runData.picks.R, currentDepth),
      T: pickAtDepth(runData.picks.T, currentDepth),
    }),
    [currentDepth, runData.picks],
  )
  const references = useMemo(() => vendorReferences(vendor, currentDepth), [currentDepth, vendor])
  const depthMin = info?.depth_min_m ?? 0
  const depthMax = info?.depth_max_m ?? 0
  const depthWindow = config.depthWindow ?? null
  const viewDepthMin = depthWindow
    ? Math.max(depthMin, (currentDepth ?? depthMin) - depthWindow / 2)
    : depthMin
  const viewDepthMax = depthWindow
    ? Math.min(depthMax, viewDepthMin + depthWindow)
    : depthMax
  const runModes = availableModes(job?.summary?.modes, job?.mode)
  const stale =
    job?.status === 'done' &&
    runSignature !== null &&
    runSignature !== `${paramsKey}|${config.mode ?? 'RT'}`
  const [mainTab, setMainTab] = useState<'analysis' | 'logs'>('analysis')

  const logTrack = (mode: 'R' | 'T') => (
    <Card
      title={`${mode} log (m)`}
      hint="click/drag selects depth"
      actions={
        <span className="flex items-center gap-2 text-[9px] text-slate-500">
          <Legend color="#ffffff" label="P/S" />
          <Legend color="#4dd0e1" label="DTCO" />
          <Legend color="#ffd60a" label="DTSM" />
        </span>
      }
    >
      <div className="h-[420px] min-[1500px]:h-[calc(100vh_-_220px)]">
        <SonicLogTrack
          projection={runData.projection[mode]}
          picks={runData.picks[mode]}
          vendor={vendor}
          params={params}
          gamma={config.panelGamma ?? 1.8}
          depthMin={viewDepthMin}
          depthMax={viewDepthMax}
          axisDepthMax={viewDepthMax}
          selectedDepth={currentDepth}
          onSeek={handleSeekDepth}
          depthWindow={config.depthWindow ?? null}
          onDepthWindowChange={(value) => update({ depthWindow: value })}
          emptyMessage={
            runDataLoading
              ? 'Loading run picks…'
              : runData.errors[mode]
                ? runData.errors[mode]
                : runModes.includes(mode)
                  ? 'Run STC to populate this track.'
                  : `Run STC in ${mode} mode to populate this track.`
          }
        />
      </div>
    </Card>
  )

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#0b1020] text-slate-200" data-document-id={documentId}>
      <header className="flex flex-wrap items-center gap-2 border-b border-slate-800 px-3 py-2">
        <Waves className="h-4 w-4 text-sky-400" />
        <span className="mr-2 text-xs font-semibold tracking-wide text-slate-300">SONIC PROCESSING LAB</span>

        <span className="truncate text-xs text-slate-500" data-testid="database-source-label">
          {info ? `${info.well_name || 'Well'} · ${info.file_name} · ${info.waveform_channel}` : 'Choose waveforms in the source panel'}
        </span>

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
        <aside className="flex w-[280px] shrink-0 flex-col gap-3 overflow-y-auto border-r border-slate-800 p-3 text-[11px]">
          <Card title="Source">
            <div className={busy !== null || running ? 'pointer-events-none opacity-50' : ''}>
              <DatabaseWaveformPicker
                sources={database}
                error={databaseError}
                datasetId={datasetId}
                channel={config.waveformChannel ?? null}
                onChange={applyPick}
              />
            </div>
          </Card>

          <SonicControlPanel
            params={params}
            onParam={handleParam}
            onStackLevels={handleStackLevels}
            gamma={config.panelGamma ?? 1.8}
            onGamma={(value) => update({ panelGamma: value })}
            depthIndex={depthIndex}
            nLevels={info?.n_levels ?? 0}
            currentDepth={currentDepth}
            depthMin={info?.depth_min_m ?? null}
            depthMax={info?.depth_max_m ?? null}
            onDepthIndex={setDepthIndex}
            onRun={() => void handleRun()}
            onReset={handleReset}
            running={running}
            busy={busy !== null}
            job={job}
            stale={stale}
            config={config}
            onConfigChange={update}
            wellId={info?.well_id ?? null}
            nReceivers={info?.n_receivers ?? 13}
          />
        </aside>

        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto p-3">
          <div className="mb-3 flex gap-1">
            {(['analysis', 'logs'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                className={`rounded border px-3 py-1 text-[10px] ${
                  mainTab === tab
                    ? 'border-sky-600 bg-sky-900/40 text-sky-200'
                    : 'border-slate-700 text-slate-400 hover:border-slate-500'
                }`}
                onClick={() => setMainTab(tab)}
              >
                {tab === 'analysis' ? 'Analysis' : 'R/T logs'}
              </button>
            ))}
          </div>

          {mainTab === 'analysis' ? (
            <div className="space-y-3">
              <Card
                title={`Gather @ ${section?.depth_m[0]?.toFixed(2) ?? currentDepth?.toFixed(2) ?? '—'} m R-depth`}
                hint="filtered · dashed = R pick P cyan / S yellow"
              >
                <div className="h-[300px]">
                  <WiggleCanvas
                    traces={sectionTraces}
                    shape={sectionShape}
                    dtUs={section?.dt_us ?? info?.dt_us ?? 10}
                    spM={section?.sp_m ?? info?.sp_m ?? null}
                    picks={depthPicks.R}
                    depthLabel={currentDepth ? `${currentDepth.toFixed(2)} m` : ''}
                  />
                </div>
              </Card>

              <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                {(['R', 'T'] as const).map((mode) => (
                  <Card
                    key={mode}
                    title={`${mode}-mode map · NRSA ${params.nrsa === 13 ? 'Full' : params.nrsa}`}
                    hint="X = time · Y = slowness · contours ρ = 0.6/0.75/0.9"
                  >
                    {mapErrors[mode] ? (
                      <p className="mb-1 text-[10px] text-rose-300">{mapErrors[mode]}</p>
                    ) : null}
                    <div className="h-[320px]">
                      <HeatmapCanvas
                        values={mapValues[mode]}
                        slowness={currentMaps[mode]?.slowness ?? []}
                        times={currentMaps[mode]?.times ?? []}
                        inband={currentMaps[mode]?.inband ?? []}
                        params={params}
                        picks={depthPicks[mode]}
                        references={references}
                        label={
                          mode === 'R'
                            ? `R: ${currentMaps.R?.geometry.measurement_count ?? params.nrsa ** 2} traces (${currentMaps.R?.geometry.nrsa ?? params.nrsa} × ${currentMaps.R?.geometry.nrsa ?? params.nrsa}) · output ${currentMaps.R?.geometry.output_depth_m.toFixed(2) ?? '—'} m`
                            : `T: ${currentMaps.T?.geometry.measurement_count ?? params.nrsa ** 2} traces (${currentMaps.T?.geometry.nrsa ?? params.nrsa} × ${currentMaps.T?.geometry.nrsa ?? params.nrsa}) · output ${currentMaps.T?.geometry.output_depth_m.toFixed(2) ?? '—'} m`
                        }
                        gamma={config.panelGamma ?? 1.8}
                        emptyMessage={
                          mapErrors[mode] ? 'Map unavailable.' : info ? 'Computing map…' : 'Open a source to compute the map.'
                        }
                      />
                    </div>
                  </Card>
                ))}
              </div>

              <Card title="Projection ρ(s)" hint="max coherence over the head-wave time band">
                {runData.errors[projectionMode] ? (
                  <p className="mb-1 text-[10px] text-rose-300">{runData.errors[projectionMode]}</p>
                ) : null}
                <ProjectionPanel
                  map={currentMaps[projectionMode]}
                  params={params}
                  picks={runData.picks}
                  references={references}
                  mode={projectionMode}
                  onModeChange={setProjectionMode}
                  depth={currentDepth}
                  stale={stale}
                />
              </Card>

              {job ? <RunSummary job={job} onRefresh={() => setPayloadVersion((value) => value + 1)} /> : null}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
              {logTrack('R')}
              {logTrack('T')}
            </div>
          )}
        </main>
      </div>
    </div>
  )
}

function plainError(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason)
}

function Card({
  title,
  hint,
  actions,
  children,
}: {
  title: string
  hint?: string
  actions?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="rounded border border-slate-800 bg-[#0d1119] p-3">
      <div className="mb-2 flex flex-wrap items-baseline gap-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">{title}</h2>
        {hint ? <span className="text-[10px] text-slate-500">{hint}</span> : null}
        {actions ? <span className="ml-auto">{actions}</span> : null}
      </div>
      {children}
    </section>
  )
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className="h-2 w-2 rounded-sm" style={{ background: color }} />
      {label}
    </span>
  )
}

function RunSummary({ job, onRefresh }: { job: JobStatus; onRefresh: () => void }) {
  const summary = job.summary
  const modes = summary ? Object.entries(summary.modes) : []
  return (
    <Card title="Run summary" hint={job.message}>
      <div className="space-y-1 text-[11px] text-slate-400">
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
          <div className="h-full bg-sky-500 transition-[width]" style={{ width: `${Math.round(job.progress * 100)}%` }} />
        </div>
        {modes.map(([mode, block]) => (
          <div key={mode} className="flex flex-wrap gap-x-3 gap-y-0.5 rounded bg-[#111a33] px-2 py-1">
            <span className="text-slate-300">{block.label}</span>
            <span>
              P <span className="font-mono text-sky-300">{block.p_accepted}</span>
              {block.p_median_us_ft !== null ? <span className="font-mono text-slate-500"> · {block.p_median_us_ft.toFixed(1)}</span> : null}
            </span>
            <span>
              S <span className="font-mono text-amber-300">{block.s_accepted}</span>
              {block.s_median_us_ft !== null ? <span className="font-mono text-slate-500"> · {block.s_median_us_ft.toFixed(1)}</span> : null}
            </span>
          </div>
        ))}
        {summary?.rt_agreement ? (
          <div className="flex justify-between">
            <span>RT within {summary.rt_agreement.tolerance_us_ft} µs/ft</span>
            <span className="font-mono">
              {summary.rt_agreement.within_tolerance}/{summary.rt_agreement.compared}
            </span>
          </div>
        ) : null}
        {job.status === 'done' ? (
          <button
            type="button"
            className="mt-1 w-full rounded border border-slate-700 px-1 py-0.5 text-[10px] hover:border-slate-500"
            onClick={onRefresh}
          >
            {job.curves.length > 0 ? `${job.curves.length} curves written · ` : ''}refresh payloads
          </button>
        ) : null}
      </div>
    </Card>
  )
}

function summarise(job: JobStatus): string {
  const modes = job.summary ? Object.entries(job.summary.modes) : []
  if (modes.length === 0) return 'Run complete.'
  return modes
    .map(([mode, block]) => `${mode}: P ${block.p_accepted}${block.s_accepted ? ` · S ${block.s_accepted}` : ''}`)
    .join('  |  ')
}
