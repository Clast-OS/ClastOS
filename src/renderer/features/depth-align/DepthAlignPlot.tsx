/**
 * Depth Alignment — manual tie-point alignment of a target log against a
 * reference log, with live warped preview and a save into a new curve.
 *
 * The live preview uses the TypeScript warp twin (`warp.ts`); the saved
 * (full-resolution) result is computed by the backend from the same tie
 * points via `POST /depth-align/save`, so preview and output stay identical.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent as ReactDragEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { ArrowRight, Check, Hand, Maximize2, MousePointer2, Plus, Sparkles, Trash2, Wand2 } from 'lucide-react'
import { fetchBackendJson } from '../../lib/backendClient'
import { SaveShiftTableDialog } from './SaveShiftTableDialog'
import { usePlotInstance } from '../../hooks/usePlotInstance'
import { useProjectStore } from '../../shared/stores/projectStore'
import { usePropertiesStore } from '../../stores/propertiesStore'
import { CURVE_DRAG_MIME, type CurveDragPayload } from '../../shared/types/drag'
import { CurveSearchSelect } from '../crossplot/components/CurveSearchSelect'
import type { ResolveCurveMatch } from '../crossplot/components/CurveSearchSelect.types'
import type { PlotComponentProps } from '../types'
import DepthAlignCanvas, { LAYOUT_WIDTH, dropSlotForX, type AlignTool, type PendingClick, type TrackSide } from './DepthAlignCanvas'
import { fetchCurveSeries } from './curveApi'
import { runDepthAlignReview } from './reviewApi'
import { createAnchorId, deriveAnchorTrendDelta, ensureUniqueAnchorIds, fitViewport, insertAnchorSorted, sumAbsShift, type DepthViewport } from './alignGeometry'
import { useElementSize } from './useElementSize'
import { warpTargetToReference, extendWarpedDepths } from './warp'
import { runAutoDTW, runOptimizedDTW, type OptimizeDtwResult } from './dtwBridge'
import type { CurveSeries, DepthAlignAnchor, DepthAlignConfig, DepthAlignCurveRef, DepthAlignDtwOptimizeSettings, DepthAlignDtwSettings, DepthAlignSaveResponse } from './types'
import { DEFAULT_DTW_OPTIMIZE_SETTINGS, DEFAULT_DTW_SETTINGS, DEFAULT_PREVIEW_POINTS } from './types'

type SaveState = { status: 'idle' | 'saving' | 'saved' | 'error'; message: string }
type OptimizeState = { busy: boolean; result: OptimizeDtwResult | null; message: string | null; error: string | null }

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
  const [optimize, setOptimize] = useState<OptimizeState>({ busy: false, result: null, message: null, error: null })
  const [reviewBusy, setReviewBusy] = useState(false)
  const [reviewUndoAnchors, setReviewUndoAnchors] = useState<DepthAlignAnchor[] | null>(null)
  const [saveShiftOpen, setSaveShiftOpen] = useState(false)

  const configAnchors = useMemo(() => ensureUniqueAnchorIds(activeConfig.anchors ?? []), [activeConfig])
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

  // Depth grid the warped preview is sampled on: the reference grid extended
  // to the mapped target extent, so a shift that pushes target data past the
  // reference range extends the preview instead of cutting the curve.
  const warpedDepths = useMemo(() => {
    if (!referenceSeries || !targetSeries || anchors.length === 0) return referenceSeries?.depth ?? []
    try {
      return extendWarpedDepths(referenceSeries.depth, targetSeries.depth, anchors.map((anchor) => ({ refDepth: anchor.refDepth, tgtDepth: anchor.tgtDepth })))
    } catch {
      return referenceSeries.depth
    }
  }, [referenceSeries, targetSeries, anchors])

  // Depth bounds for Fit / the opening view: both curves plus the warped
  // grid (which can reach past the reference range after a shift).
  const fitBounds = useMemo(() => {
    const froms: number[] = []
    const tos: number[] = []
    if (referenceSeries) { froms.push(referenceSeries.depth_from); tos.push(referenceSeries.depth_to) }
    if (targetSeries) { froms.push(targetSeries.depth_from); tos.push(targetSeries.depth_to) }
    if (warpedDepths.length > 0) {
      froms.push(warpedDepths[0])
      tos.push(warpedDepths[warpedDepths.length - 1])
    }
    if (froms.length === 0) return null
    return { from: Math.min(...froms), to: Math.max(...tos) }
  }, [referenceSeries, targetSeries, warpedDepths])

  // Fit the depth viewport whenever the loaded curve pair changes.
  const fittedFor = useRef('')
  useEffect(() => {
    if (!referenceSeries && !targetSeries) return
    const key = `${referenceSeries?.curve_id ?? ''}|${targetSeries?.curve_id ?? ''}`
    if (fittedFor.current === key) return
    fittedFor.current = key
    if (!fitBounds) return
    const { from, to } = fitBounds
    // Classic well-log 1:50 opening view (≈50 depth units per inch at
    // ~60 px/inch), centred on the data instead of auto-fitting the whole
    // interval — less squeezed, preserves spatial reading habits while still
    // scrollable.
    const availableHeight = Math.max(canvasHeight - 48, 1)
    const scaleSpan = availableHeight * (50 / 60)
    setViewport({ top: (from + to) / 2 - scaleSpan / 2, base: (from + to) / 2 + scaleSpan / 2 })
    setSelectedAnchorId(null)
    setPending(null)
  }, [referenceSeries, targetSeries, fitBounds])

  const warped = useMemo(() => {
    if (!referenceSeries || !targetSeries || anchors.length === 0) return []
    try {
      return warpTargetToReference(
        warpedDepths,
        targetSeries.depth,
        targetSeries.value,
        anchors.map((anchor) => ({ refDepth: anchor.refDepth, tgtDepth: anchor.tgtDepth })),
      )
    } catch {
      return []
    }
  }, [warpedDepths, referenceSeries, targetSeries, anchors])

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
      try { await useProjectStore.getState().refreshProjectBrowser(); } catch (e) { console.warn('refresh failed', e); }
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
      onClick={() => usePropertiesStore.getState().clearContext()}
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
           disabled={!referenceSeries || !targetSeries || dtwBusy || optimize.busy}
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
           disabled={!referenceSeries || !targetSeries || optimize.busy || dtwBusy}
           title="One-click alternative to AUTO-DTW: searches the best DTW parameters per interval and applies the result, scored against the original AUTO-DTW output."
           onClick={() => {
             if (!referenceSeries || !targetSeries) return
             setOptimize({ busy: true, result: null, message: null, error: null })
             window.setTimeout(async () => {
               try {
                 const result = await runOptimizedDTW(referenceSeries, targetSeries, {
                   optimize: { ...DEFAULT_DTW_OPTIMIZE_SETTINGS, ...(activeConfig.dtwOptimize ?? {}) } as DepthAlignDtwOptimizeSettings,
                   baseline: { ...DEFAULT_DTW_SETTINGS, ...(activeConfig.dtw ?? {}) } as DepthAlignDtwSettings,
                 })
                 const newAnchors = result.anchors
                   .map((tie) => ({ id: createAnchorId(), refDepth: tie.refDepth, tgtDepth: tie.tgtDepth }))
                   .sort((a, b) => a.refDepth - b.refDepth)
                 commitAnchors(newAnchors)
                 setSelectedAnchorId(null)
                 setPending(null)
                 setTool('select')
                 setOptimize({
                   busy: false,
                   result,
                   message: `Optimized-DTW applied ${newAnchors.length} tie point(s) across ${result.intervals.length} interval(s), tuned per interval · score ${result.baselineScore.toFixed(2)} → ${result.optimizedScore.toFixed(2)} vs original AUTO-DTW.`,
                   error: null,
                 })
               } catch (error) {
                 setOptimize({ busy: false, result: null, message: null, error: errorMessage(error) })
               }
             }, 0)
           }}
           className="flex items-center gap-1 rounded-[6px] border px-2 py-1 text-[11px] border-borderColor text-text-secondary hover:text-text-primary disabled:opacity-50"
         >
           <Wand2 size={12} />{optimize.busy ? 'Optimizing…' : 'Optimized-DTW'}
         </button>
        <button
          type="button"
          disabled={!referenceSeries || !targetSeries || anchors.length === 0}
          title="Save the current anchors as a reusable depth shift table."
          onClick={() => setSaveShiftOpen(true)}
          className="flex items-center gap-1 rounded-[6px] border px-2 py-1 text-[11px] border-borderColor text-text-secondary hover:text-text-primary disabled:opacity-50"
        >
          Save shift table
        </button>
        <button
          type="button"
          disabled={!referenceSeries || !targetSeries || anchors.length === 0 || reviewBusy || dtwBusy || optimize.busy}
          title="Run the numeric (+optional VLM) anchor review and show suggestions as ghost anchors."
          onClick={() => {
            if (!reference || !target || !referenceSeries || !targetSeries) return
            setReviewBusy(true)
            window.setTimeout(async () => {
              try {
                const result = await runDepthAlignReview({
                  reference_curve_id: reference.curveId,
                  target_curve_id: target.curveId,
                  anchors: anchors.map((a) => ({ ref_depth: a.refDepth, tgt_depth: a.tgtDepth })),
                  vlm_enabled: false,
                })
                // snapshot for undo
                setReviewUndoAnchors([...anchors])
                // auto-apply all suggestions
                let next = [...anchors]
                for (const sg of result.suggestions) {
                  if (sg.action === 'move' && sg.anchor_id) {
                    next = next.map((a) => a.id === sg.anchor_id ? { ...a, refDepth: sg.depth_ref, tgtDepth: sg.depth_target } : a)
                  } else if (sg.action === 'add') {
                    // Suggestion ids come from the backend and must not collide
                    // with an existing anchor: React keys, drag, and delete all
                    // match on id.
                    const usedIds = new Set(next.map((a) => a.id))
                    const id = sg.anchor_id && !usedIds.has(sg.anchor_id) ? sg.anchor_id : createAnchorId()
                    next = [...next, { id, refDepth: sg.depth_ref, tgtDepth: sg.depth_target }]
                  } else if (sg.action === 'remove' && sg.anchor_id) {
                    next = next.filter((a) => a.id !== sg.anchor_id)
                  }
                }
                commitAnchors(next)
                setSaveState({ status: 'idle', message: `Review applied ${result.suggestions.length} suggestion(s). Undo available.` })
              } catch (error) {
                setSaveState({ status: 'error', message: errorMessage(error) })
              } finally {
                setReviewBusy(false)
              }
            }, 0)
          }}
          className="flex items-center gap-1 rounded-[6px] border px-2 py-1 text-[11px] border-borderColor text-text-secondary hover:text-text-primary disabled:opacity-50"
        >
          {reviewBusy ? 'Reviewing…' : 'Review anchors'}
        </button>
        {toolButton('pan', 'Pan', Hand)}
        <span className="mx-1 h-4 w-px bg-borderColor" />
        <button
          type="button"
          disabled={!viewport && !referenceSeries && !targetSeries}
          onClick={() => {
            if (!fitBounds) return
            setViewport(fitViewport(fitBounds.from, fitBounds.to))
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
        {optimize.error && <span className="text-[11px] text-red-400">{optimize.error}</span>}
        {optimize.message && <span className="text-[11px] text-text-secondary">{optimize.message}</span>}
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
            warpedDepths={warpedDepths}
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
      <SaveShiftTableDialog open={saveShiftOpen} defaultName={`SHIFT_TABLE_${target?.curveName ?? "TARGET"}_to_${reference?.curveName ?? "REFERENCE"}`} onClose={() => setSaveShiftOpen(false)} onSave={(name) => {
        setSaveShiftOpen(false)
        if (!reference) return
        window.setTimeout(async () => {
          try {
            await fetchBackendJson('/depth-shift/tables', {
              method: 'POST',
              body: JSON.stringify({
                well_id: reference.wellId,
                name,
                anchors: anchors.map((a) => ({ ref_depth: a.refDepth, tgt_depth: a.tgtDepth })),
              }),
            })
            setSaveState({ status: 'idle', message: `Saved shift table "${name}".` })
            try { await useProjectStore.getState().refreshProjectBrowser(); } catch (e) { console.warn('refresh failed', e); }
          } catch (error) {
            setSaveState({ status: 'error', message: errorMessage(error) })
          }
        }, 0)
      }} />
      {reviewUndoAnchors && (
        <div className="mt-2 flex items-center gap-2 rounded-[6px] border border-borderColor bg-bg-secondary p-2 text-[11px]">
          <span>Review applied. Anchors updated.</span>
          <button type="button" className="rounded border px-2 py-1" onClick={() => {
            if (reviewUndoAnchors) {
              commitAnchors(reviewUndoAnchors)
              setReviewUndoAnchors(null)
              setSaveState({ status: 'idle', message: 'Review undone.' })
            }
          }}>Undo review</button>
        </div>
      )}
    </div>
  )
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.'
}
