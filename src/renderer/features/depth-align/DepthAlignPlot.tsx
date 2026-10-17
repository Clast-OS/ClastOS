/**
 * Depth Alignment — manual tie-point alignment of a target log against a
 * reference log, with live warped preview and a save into a new curve.
 *
 * The live preview uses the TypeScript warp twin (`warp.ts`); the saved
 * (full-resolution) result is computed by the backend from the same tie
 * points via `POST /depth-align/save`, so preview and output stay identical.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent as ReactDragEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { ArrowRight, Check, Hand, Maximize2, MousePointer2, Plus, Sparkles, Trash2 } from 'lucide-react'
import { fetchBackendJson } from '../../lib/backendClient'
import { usePlotInstance } from '../../hooks/usePlotInstance'
import { useProjectStore } from '../../shared/stores/projectStore'
import { CURVE_DRAG_MIME, type CurveDragPayload } from '../../shared/types/drag'
import { CurveSearchSelect } from '../crossplot/components/CurveSearchSelect'
import type { ResolveCurveMatch } from '../crossplot/components/CurveSearchSelect.types'
import type { PlotComponentProps } from '../types'
import DepthAlignCanvas, { LAYOUT_WIDTH, dropSlotForX, type AlignTool, type PendingClick, type TrackSide } from './DepthAlignCanvas'
import { fetchCurveSeries } from './curveApi'
import { runDepthAlignAssist } from './assistApi'
import { createAnchorId, deriveAnchorTrendDelta, fitViewport, insertAnchorSorted, sumAbsShift, type DepthViewport } from './alignGeometry'
import { useElementSize } from './useElementSize'
import { warpTargetToReference } from './warp'
import { runAutoDTW } from './dtwBridge'
import type { CurveSeries, DepthAlignAnchor, DepthAlignConfig, DepthAlignCurveRef, DepthAlignSaveResponse } from './types'
import { DEFAULT_DTW_SETTINGS, DEFAULT_PREVIEW_POINTS } from './types'

type SaveState = { status: 'idle' | 'saving' | 'saved' | 'error'; message: string }

export default function DepthAlignPlot(props: PlotComponentProps) {
  const { config, onConfigChange } = props
  const { instance } = usePlotInstance(props, 'depth_align')
  const activeConfig = (instance?.config ?? config) as DepthAlignConfig
  const reference = activeConfig.reference ?? null
  const target = activeConfig.target ?? null
  const referenceCurveId = reference?.curveId ?? null
  const targetCurveId = target?.curveId ?? null

  const [referenceSeries, setReferenceSeries] = useState<CurveSeries | null>(null)
  const [targetSeries, setTargetSeries] = useState<CurveSeries | null>(null)
  const [loadingCount, setLoadingCount] = useState(0)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [viewport, setViewport] = useState<DepthViewport | null>(null)
  const [tool, setTool] = useState<AlignTool>('select')
  const [selectedAnchorId, setSelectedAnchorId] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingClick | null>(null)
  const [saveState, setSaveState] = useState<SaveState>({ status: 'idle', message: '' })
  const [dragActive, setDragActive] = useState(false)
  const [dropSlot, setDropSlot] = useState<'reference' | 'target' | null>(null)
  const [dropMessage, setDropMessage] = useState<string | null>(null)
  const [dtwBusy, setDtwBusy] = useState(false)
  const [assistBusy, setAssistBusy] = useState(false)

  const configAnchors = useMemo(() => activeConfig.anchors ?? [], [activeConfig])
  const [anchors, setAnchors] = useState<DepthAlignAnchor[]>(configAnchors)
  const anchorsRef = useRef(anchors)
  anchorsRef.current = anchors
  useEffect(() => { setAnchors(configAnchors) }, [configAnchors])

  const { ref: sizeRef, size } = useElementSize<HTMLDivElement>()

  // Fetch the two series independently; a curve change never blocks the other.
  useEffect(() => {
    if (!referenceCurveId) { setReferenceSeries(null); return }
    const tRef = performance.now()
    console.log('[perf] ref-fetch-start', referenceCurveId)
    let cancelled = false
    setLoadingCount((count) => count + 1)
    fetchCurveSeries(referenceCurveId, DEFAULT_PREVIEW_POINTS)
      .then((series) => {
        console.log('[perf] ref-fetch-end', referenceCurveId, 'ms=', Math.round(performance.now() - tRef))
        if (!cancelled) { setReferenceSeries(series); setLoadError(null) }
      })
      .catch((error) => { if (!cancelled) setLoadError(errorMessage(error)) })
      .finally(() => { if (!cancelled) setLoadingCount((count) => Math.max(count - 1, 0)) })
    return () => { cancelled = true }
  }, [referenceCurveId])

  useEffect(() => {
    if (!targetCurveId) { setTargetSeries(null); return }
    const tTgt = performance.now()
    console.log('[perf] tgt-fetch-start', targetCurveId)
    let cancelled = false
    setLoadingCount((count) => count + 1)
    fetchCurveSeries(targetCurveId, DEFAULT_PREVIEW_POINTS)
      .then((series) => {
        console.log('[perf] tgt-fetch-end', targetCurveId, 'ms=', Math.round(performance.now() - tTgt))
        if (!cancelled) { setTargetSeries(series); setLoadError(null) }
      })
      .catch((error) => { if (!cancelled) setLoadError(errorMessage(error)) })
      .finally(() => { if (!cancelled) setLoadingCount((count) => Math.max(count - 1, 0)) })
    return () => { cancelled = true }
  }, [targetCurveId])

  // Fit the depth viewport whenever the loaded curve pair changes.
  const fittedFor = useRef('')
  useEffect(() => {
    if (!referenceSeries && !targetSeries) return
    const key = `${referenceSeries?.curve_id ?? ''}|${targetSeries?.curve_id ?? ''}`
    if (fittedFor.current === key) return
    fittedFor.current = key
    const ranges = [referenceSeries, targetSeries].filter((series): series is CurveSeries => series !== null)
    const from = Math.min(...ranges.map((series) => series.depth_from))
    const to = Math.max(...ranges.map((series) => series.depth_to))
    // Classic well-log 1:200 opening view (≈200 depth units per inch at
    // ~60 px/inch), centred on the data instead of auto-fitting the whole
    // interval — preserves spatial reading habits while still scrollable.
    const availableHeight = Math.max(canvasHeight - 48, 1)
    const scaleSpan = availableHeight * (200 / 60)
    setViewport({ top: (from + to) / 2 - scaleSpan / 2, base: (from + to) / 2 + scaleSpan / 2 })
    setSelectedAnchorId(null)
    setPending(null)
  }, [referenceSeries, targetSeries])

  const warped = useMemo(() => {
    if (!referenceSeries || !targetSeries || anchors.length === 0) return []
    try {
      return warpTargetToReference(
        referenceSeries.depth,
        targetSeries.depth,
        targetSeries.value,
        anchors.map((anchor) => ({ refDepth: anchor.refDepth, tgtDepth: anchor.tgtDepth })),
      )
    } catch {
      return []
    }
  }, [referenceSeries, targetSeries, anchors])

  const commitAnchors = useCallback((next: DepthAlignAnchor[]) => {
    setAnchors(next)
    onConfigChange({ ...activeConfig, anchors: next })
  }, [activeConfig, onConfigChange])

  const handleTrackClick = (side: TrackSide, depth: number, isAdd: boolean, instant?: boolean) => {
    const mapped: TrackSide = side === 'overlay' ? 'tgt' : side
    if (instant && isAdd) {
      const isTarget = side === 'overlay' || side === 'tgt'
      const trendOffset = isTarget
        ? deriveAnchorTrendDelta(anchors, depth, 'tgtDepth')
        : deriveAnchorTrendDelta(anchors, depth, 'refDepth')
      const anchor: DepthAlignAnchor = isTarget
        ? { id: createAnchorId(), refDepth: depth - trendOffset, tgtDepth: depth }
        : { id: createAnchorId(), refDepth: depth, tgtDepth: depth + trendOffset }
      commitAnchors(insertAnchorSorted(anchors, anchor))
      setSelectedAnchorId(anchor.id)
      setPending(null)
      return
    }
    if (!isAdd) { setSelectedAnchorId(null); return }
    if (!pending) { setPending({ side: mapped, depth }); return }
    if (pending.side === mapped) { setPending({ side: mapped, depth }); return }
    const anchor: DepthAlignAnchor = pending.side === 'ref'
      ? { id: createAnchorId(), refDepth: pending.depth, tgtDepth: depth }
      : { id: createAnchorId(), refDepth: depth, tgtDepth: pending.depth }
    commitAnchors(insertAnchorSorted(anchors, anchor))
    setSelectedAnchorId(anchor.id)
    setPending(null)
  }

  // Only the side being dragged changes; dragging on the preview (overlay)
  // or target track adjusts the target tie-point depth without moving the
  // (fixed) reference side.
  const handleAnchorMove = (anchorId: string, side: TrackSide, depth: number) => {
    setAnchors((current) => current.map((anchor) => (
      anchor.id === anchorId
        ? (side === 'ref' ? { ...anchor, refDepth: depth } : { ...anchor, tgtDepth: depth })
        : anchor
    )))
  }

  const handleAnchorMoveEnd = () => {
    onConfigChange({ ...activeConfig, anchors: anchorsRef.current })
  }

  const removeAnchor = useCallback((anchorId: string) => {
    commitAnchors(anchors.filter((anchor) => anchor.id !== anchorId))
    setSelectedAnchorId((current) => (current === anchorId ? null : current))
  }, [anchors, commitAnchors])

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      if (pending) setPending(null)
      else if (tool !== 'select') setTool('select')
      else setSelectedAnchorId(null)
      return
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && selectedAnchorId) {
      event.preventDefault()
      removeAnchor(selectedAnchorId)
    }
  }

  const handleCurvePick = (side: 'reference' | 'target') => (match: ResolveCurveMatch) => {
    setDropMessage(null)
    const curveRef: DepthAlignCurveRef = {
      curveId: match.curve_id, curveName: match.curve_name, unit: match.unit,
      wellId: match.well_id, wellName: match.well_name,
    }
    const otherSide = side === 'reference' ? 'target' : 'reference'
    const otherCurve = side === 'reference' ? target : reference
    const base = { ...activeConfig, wellId: match.well_id, wellName: match.well_name }
    const clearingWell = Boolean(otherCurve && otherCurve.wellId !== match.well_id)
    const next = {
      ...base,
      [side]: curveRef,
      ...(clearingWell ? { [otherSide]: null } : {}),
    } as DepthAlignConfig
    const _dropT0 = performance.now()
    onConfigChange(next)
    console.log('[perf] drop-contract-ms', Math.round(performance.now()-_dropT0))
    if (clearingWell) {
      setDropMessage(`Set ${side} to ${match.curve_name} — cleared the ${otherSide} curve, because both curves must belong to the same well (${match.well_name}).`)
    } else {
      setDropMessage(null)
    }
  }

  // --- Explorer drag and drop -------------------------------------------------
  // Curves can be dragged from the project browser onto the plot. The only
  // restriction is that both curves must belong to one well: the dropped
  // curve's well always wins and a counterpart from another well is cleared
  // with an explanation.
  const isCurveDrag = (event: ReactDragEvent<HTMLDivElement>): boolean =>
    Boolean(event.dataTransfer?.types?.includes(CURVE_DRAG_MIME))

  const computeDropSlot = (clientX: number): 'reference' | 'target' | null => {
    const container = sizeRef.current
    if (!container || !viewport) return dropSlotForX(-1, Boolean(reference), Boolean(target))
    const canvasX = clientX - container.getBoundingClientRect().left + container.scrollLeft
    return dropSlotForX(canvasX, Boolean(reference), Boolean(target))
  }

  const endCurveDrag = () => {
    setDragActive(false)
    setDropSlot(null)
  }

  const handleDragOver = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!isCurveDrag(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    setDragActive(true)
    setDropSlot(computeDropSlot(event.clientX))
  }

  const handleDragLeave = (event: ReactDragEvent<HTMLDivElement>) => {
    const next = event.relatedTarget as Node | null
    if (next && event.currentTarget.contains(next)) return
    endCurveDrag()
  }

  const applyCurveDrop = (slot: 'reference' | 'target', payload: CurveDragPayload) => {
    const curveRef: DepthAlignCurveRef = {
      curveId: payload.curveId, curveName: payload.curveName, unit: payload.unit || '',
      wellId: payload.wellId, wellName: payload.wellName,
    }
    const otherCurve = slot === 'reference' ? target : reference
    const clearingWell = Boolean(otherCurve && otherCurve.wellId !== payload.wellId)
    const base: DepthAlignConfig = { ...activeConfig, wellId: payload.wellId, wellName: payload.wellName }
    const next: DepthAlignConfig = slot === 'reference'
      ? { ...base, reference: curveRef, ...(clearingWell ? { target: null } : {}) }
      : { ...base, target: curveRef, ...(clearingWell ? { reference: null } : {}) }
    const _dropT0 = performance.now()
    onConfigChange(next)
    console.log('[perf] drop-contract-ms', Math.round(performance.now()-_dropT0))
    if (clearingWell) {
      setDropMessage(`Set ${slot} to ${payload.curveName} — cleared the ${slot === 'reference' ? 'target' : 'reference'} curve, because both curves must belong to the same well (${payload.wellName}).`)
    } else {
      setDropMessage(null)
    }
  }

  const handleDrop = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!isCurveDrag(event)) return
    event.preventDefault()
    const slot = computeDropSlot(event.clientX)
    endCurveDrag()
    let payload: CurveDragPayload | null = null
    try {
      payload = JSON.parse(event.dataTransfer.getData(CURVE_DRAG_MIME)) as CurveDragPayload
    } catch {
      payload = null
    }
    if (!payload?.curveId || !payload.wellId) return
    if (!slot) {
      setDropMessage('Drop onto the REFERENCE or TARGET track to choose which curve to replace.')
      return
    }
    applyCurveDrop(slot, payload)
  }

  const handleSave = async () => {
    if (!reference || !target || anchors.length === 0) return
    setSaveState({ status: 'saving', message: '' })
    try {
      const response = await fetchBackendJson<DepthAlignSaveResponse>('/depth-align/save', {
        method: 'POST',
        body: JSON.stringify({
          reference_curve_id: reference.curveId,
          target_curve_id: target.curveId,
          anchors: anchors.map((anchor) => ({ ref_depth: anchor.refDepth, tgt_depth: anchor.tgtDepth })),
          output: {
            curve_name: activeConfig.outputCurveName || undefined,
            dataset_name: activeConfig.outputDatasetName || undefined,
            on_conflict: activeConfig.onConflict ?? 'overwrite',
          },
        }),
      })
      setSaveState({
        status: 'saved',
        message: `Saved ${response.curve.curve_name} → ${response.curve.dataset_name} · ${response.summary.tie_points} tie point(s) · mean |shift| ${response.summary.mean_abs_shift.toFixed(3)}`,
      })
      void useProjectStore.getState().refreshProjectBrowser()
    } catch (error) {
      setSaveState({ status: 'error', message: errorMessage(error) })
    }
  }

  const wellScope = activeConfig.wellId ? [activeConfig.wellId] : []
  const shiftStats = sumAbsShift(anchors)
  const canvasWidth = Math.max(size.width, LAYOUT_WIDTH)
  const canvasHeight = Math.max(size.height, 420)
  const canSave = Boolean(reference && target) && anchors.length > 0 && saveState.status !== 'saving'

  const toolButton = (value: AlignTool, label: string, Icon: typeof MousePointer2) => (
    <button
      type="button"
      onClick={() => { setTool(value); if (value !== 'add') setPending(null) }}
      className={`flex items-center gap-1 rounded-[6px] border px-2 py-1 text-[11px] ${tool === value ? 'border-accentColor bg-[#252D3A] text-text-primary' : 'border-borderColor text-text-secondary hover:text-text-primary'}`}
    >
      <Icon size={12} />{label}
    </button>
  )

  return (
    <div
      className="flex h-full min-h-0 flex-col bg-base text-text-primary outline-none"
      tabIndex={0}
      onKeyDown={handleKeyDown}
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-borderColor px-3 py-2">
        <span className="text-[13px] font-medium">Depth Alignment</span>
        <div className="w-[190px]">
          <CurveSearchSelect
            datasetIds={[]}
            wellIds={wellScope}
            onSelect={handleCurvePick('reference')}
            placeholder="Reference curve…"
            valueLabel={reference?.curveName}
          />
        </div>
        <ArrowRight size={13} className="text-text-muted" />
        <div className="w-[190px]">
          <CurveSearchSelect
            datasetIds={[]}
            wellIds={wellScope}
            onSelect={handleCurvePick('target')}
            placeholder="Target curve to align…"
            valueLabel={target?.curveName}
          />
        </div>
        {!canSave && (
          <span className="text-[11px] text-text-muted">
            Save: {!reference || !target
              ? 'select both curves'
                  : anchors.length === 0
                  ? 'add a tie point'
                  : saveState.status === 'saving' ? 'saving...' : 'ready'}
          </span>
        )}
        <span className="flex-1" />
        <button
          type="button"
          disabled={!canSave}
          title={!reference || !target
            ? 'Select both reference and target curves.'
            : anchors.length === 0
              ? 'Add at least one tie point (click Add tie point).'
              : 'Save aligned curve'}
          onClick={() => void handleSave()}
          className="flex items-center gap-1 rounded-[6px] bg-accentColor px-3 py-1 text-xs text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Check size={12} />{saveState.status === 'saving' ? 'Saving…' : 'Save aligned curve'}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-borderColor px-3 py-1.5">
        {toolButton('select', 'Select', MousePointer2)}
         {toolButton('add', 'Add tie point', Plus)}
         <button
           type="button"
           disabled={!referenceSeries || !targetSeries || dtwBusy}
           onClick={() => {
             if (!referenceSeries || !targetSeries) return
             setDtwBusy(true)
             window.setTimeout(async () => {
               try {
                 const ties = await runAutoDTW(referenceSeries, targetSeries, { ...DEFAULT_DTW_SETTINGS, ...(activeConfig.dtw ?? {}) }); if (ties.length === 0) throw new Error('AUTO-DTW found no tie points.')
                 const newAnchors = ties.map((tie: any) => ({ id: createAnchorId(), refDepth: tie.refDepth, tgtDepth: tie.tgtDepth })).sort((a, b) => a.refDepth - b.refDepth)
                 commitAnchors(newAnchors)
                 setSelectedAnchorId(null)
                 setPending(null)
                 setTool('select')
                 setSaveState({ status: 'idle', message: `AUTO-DTW added ${newAnchors.length} tie point(s).` })
               } catch (error) {
                 setSaveState({ status: 'error', message: errorMessage(error) })
               } finally {
                 setDtwBusy(false)
               }
             }, 0);
           }}
           className="flex items-center gap-1 rounded-[6px] border px-2 py-1 text-[11px] border-borderColor text-text-secondary hover:text-text-primary disabled:opacity-50"
         >
           <Sparkles size={12} />{dtwBusy ? 'Running DTW...' : 'AUTO-DTW'}
         </button>
        <button
          type="button"
          disabled={!referenceSeries || !targetSeries || anchors.length === 0 || assistBusy || dtwBusy}
          title={anchors.length === 0 ? 'Drop or run AUTO-DTW to create the first anchor, then assist.' : 'Refine/add anchors with the local model (proximity-guarded).'}
          onClick={() => {
            if (!reference || !target || !referenceSeries || !targetSeries) return
            setAssistBusy(true)
            window.setTimeout(async () => {
              try {
                const result = await runDepthAlignAssist({
                  reference_curve_id: reference.curveId,
                  target_curve_id: target.curveId,
                  anchors: anchors.map((a) => ({ ref_depth: a.refDepth, tgt_depth: a.tgtDepth, id: a.id })),
                })
                commitAnchors(result.anchors.map((a) => ({ id: a.id ?? createAnchorId(), refDepth: a.refDepth, tgtDepth: a.tgtDepth })))
                const scoreNote = typeof result.score_after === 'number'
                  ? ` · alignment score ${(result.score_after).toFixed(3)}${typeof result.score_before === 'number' ? ` (was ${result.score_before.toFixed(3)})` : ''}`
                  : ''
                setSaveState({ status: 'idle', message: `${result.summary}${scoreNote}${result.skipped.length ? ` (${result.skipped.length} skipped)` : ''}` })
              } catch (error) {
                setSaveState({ status: 'error', message: errorMessage(error) })
              } finally {
                setAssistBusy(false)
              }
            }, 0)
          }}
          className="flex items-center gap-1 rounded-[6px] border px-2 py-1 text-[11px] border-borderColor text-text-secondary hover:text-text-primary disabled:opacity-50"
        >
          {assistBusy ? 'Assisting…' : 'Assist anchors'}
        </button>
        <button
          type="button"
          disabled={!referenceSeries || !targetSeries || anchors.length === 0 || assistBusy || dtwBusy || !viewport}
          title={anchors.length === 0 ? 'Drop or run AUTO-DTW to create the first anchor, then assist.' : 'Render the visible interval to an image and let the vision model second-guess the anchors into the same guarded merge.'}
          onClick={() => {
            if (!reference || !target || !referenceSeries || !targetSeries || !viewport) return
            setAssistBusy(true)
            window.setTimeout(async () => {
              try {
                const result = await runDepthAlignAssist({
                  reference_curve_id: reference.curveId,
                  target_curve_id: target.curveId,
                  anchors: anchors.map((a) => ({ ref_depth: a.refDepth, tgt_depth: a.tgtDepth, id: a.id })),
                  vision: true,
                  // The backend renders one ≤25-unit chunk image per call at
                  // the 1:100 scale and caps a call at 8 chunks: anchor bands
                  // are kept first, the rest is sampled — never widened.
                  interval: { from: viewport.top, to: viewport.base },
                })
                commitAnchors(result.anchors.map((a) => ({ id: a.id ?? createAnchorId(), refDepth: a.refDepth, tgtDepth: a.tgtDepth })))
                const scoreNote = typeof result.score_after === 'number'
                  ? ` · alignment score ${(result.score_after).toFixed(3)}${typeof result.score_before === 'number' ? ` (was ${result.score_before.toFixed(3)})` : ''}`
                  : ''
                setSaveState({ status: 'idle', message: `${result.summary}${scoreNote}${result.skipped.length ? ` (${result.skipped.length} skipped)` : ''}` })
              } catch (error) {
                setSaveState({ status: 'error', message: errorMessage(error) })
              } finally {
                setAssistBusy(false)
              }
            }, 0)
          }}
          className="flex items-center gap-1 rounded-[6px] border px-2 py-1 text-[11px] border-borderColor text-text-secondary hover:text-text-primary disabled:opacity-50"
        >
          <Sparkles size={12} />{assistBusy ? 'Assisting…' : 'Visual assist'}
        </button>
        {toolButton('pan', 'Pan', Hand)}
        <span className="mx-1 h-4 w-px bg-borderColor" />
        <button
          type="button"
          disabled={!viewport && !referenceSeries && !targetSeries}
          onClick={() => {
            const ranges = [referenceSeries, targetSeries].filter((series): series is CurveSeries => series !== null)
            if (ranges.length === 0) return
            setViewport(fitViewport(
              Math.min(...ranges.map((series) => series.depth_from)),
              Math.max(...ranges.map((series) => series.depth_to)),
            ))
          }}
          className="flex items-center gap-1 rounded-[6px] border border-borderColor px-2 py-1 text-[11px] text-text-secondary hover:text-text-primary disabled:opacity-40"
        >
          <Maximize2 size={12} />Fit
        </button>
        <button
          type="button"
          disabled={anchors.length === 0}
          onClick={() => { setPending(null); setSelectedAnchorId(null); commitAnchors([]) }}
          className="flex items-center gap-1 rounded-[6px] border border-borderColor px-2 py-1 text-[11px] text-text-secondary hover:text-text-primary disabled:opacity-40"
        >
          <Trash2 size={12} />Clear all
        </button>
        <span className="text-[11px] text-text-muted">
          {anchors.length} tie point{anchors.length === 1 ? '' : 's'}
          {anchors.length > 0 && ` · mean |Δ| ${shiftStats.meanAbsShift.toFixed(2)} · max |Δ| ${shiftStats.maxAbsShift.toFixed(2)}`}
        </span>
        {tool === 'add' && (
          <span className="text-[11px] text-text-secondary">
            {pending
              ? <>Now click the matching depth on the {pending.side === 'ref' ? 'target' : 'reference'} track · Esc cancels</>
              : 'Click the reference track, then the target track'}
          </span>
        )}
        {loadingCount > 0 && <span className="text-[11px] text-text-muted">Loading curves…</span>}
        {loadError && <span className="text-[11px] text-red-400">{loadError}</span>}
        {dropMessage && <span className="text-[11px] text-[#F59E0B]">{dropMessage}</span>}
        {saveState.status === 'error' && <span className="text-[11px] text-red-400">{saveState.message}</span>}
        {saveState.status === 'saved' && <span className="text-[11px] text-[#22C55E]">{saveState.message}</span>}
      </div>

      <div
        ref={sizeRef}
        data-testid="depth-align-drop-zone"
        className={`min-h-0 flex-1 overflow-auto ${dragActive ? 'ring-2 ring-inset ring-[#3B82F6]/50' : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {!referenceSeries && !targetSeries && (
          <div className="px-4 pt-6 text-center text-xs text-text-muted">
            {dragActive && dropSlot ? (
              <>Release to set the {dropSlot} curve.</>
            ) : (
              <>
                Pick a reference curve and a target curve above to start aligning depths.
                <br />
                Then add tie points: one click on the reference track, one on the target track.
              </>
            )}
          </div>
        )}
        {viewport && (
          <DepthAlignCanvas
            width={canvasWidth}
            height={canvasHeight}
            referenceSeries={referenceSeries}
            targetSeries={targetSeries}
            warpedValues={warped}
            anchors={anchors}
            viewport={viewport}
            tool={tool}
            selectedAnchorId={selectedAnchorId}
            pending={pending}
            dropTarget={dragActive ? dropSlot : null}
            onViewportChange={setViewport}
            onTrackClick={handleTrackClick}
            onAnchorMove={handleAnchorMove}
            onAnchorMoveEnd={handleAnchorMoveEnd}
            onAnchorSelect={setSelectedAnchorId}
            onAnchorDelete={removeAnchor}
          />
        )}
      </div>
    </div>
  )
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.'
}
