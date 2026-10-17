/**
 * SVG canvas for the Depth Alignment view: reference / target / overlay
 * tracks with tie-point handles and live gestures (add, drag, delete, zoom,
 * pan). All math lives in `alignGeometry.ts`; this file only wires DOM events
 * to callbacks.
 */
import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import {
  clampAnchorDepth,
  curvePath,
  depthToY,
  niceRange,
  panViewport,
  valueToX,
  yToDepth,
  zoomViewport,
  type DepthViewport,
} from './alignGeometry'
import type { CurveSeries, DepthAlignAnchor } from './types'

export type TrackSide = 'ref' | 'tgt' | 'overlay'
export type AlignTool = 'select' | 'add' | 'pan'
export interface PendingClick {
  side: TrackSide
  depth: number
}

const AXIS_WIDTH = 64
const TRACK_GAP = 14
const TRACK_WIDTH = 230
const OVERLAY_WIDTH = 300
const PLOT_TOP = 34
const PLOT_BOTTOM = 14
const HANDLE_RADIUS = 5
export const LAYOUT_WIDTH = AXIS_WIDTH + TRACK_WIDTH * 2 + OVERLAY_WIDTH + TRACK_GAP * 2

const REF_COLOR = '#22C55E'
const TGT_COLOR = '#F59E0B'
const TRACK_FILL = '#0F1117'
const GRID_COLOR = '#1E2530'
const BORDER_COLOR = '#233042'

interface CanvasProps {
  width: number
  height: number
  referenceSeries: CurveSeries | null
  targetSeries: CurveSeries | null
  warpedValues: Array<number | null>
  /** Depth grid the warped preview is sampled on (may extend past the
   * reference range when a shift pushes data beyond it). */
  warpedDepths: number[]
  anchors: DepthAlignAnchor[]
  viewport: DepthViewport
  tool: AlignTool
  selectedAnchorId: string | null
  pending: PendingClick | null
  dropTarget: 'reference' | 'target' | null
  onViewportChange: (viewport: DepthViewport) => void
  onTrackClick: (side: TrackSide, depth: number, isAdd: boolean, instant?: boolean) => void
  onAnchorMove: (anchorId: string, side: TrackSide, depth: number) => void
  onAnchorMoveEnd: () => void
  onAnchorSelect: (anchorId: string | null) => void
  onAnchorDelete: (anchorId: string) => void
}

export function formatDepth(value: number, span: number): string {
  const decimals = span < 1 ? 3 : span < 20 ? 2 : 1
  return value.toFixed(decimals)
}

/**
 * Map a curve drop position (canvas x) to the slot it should fill: the
 * REFERENCE / TARGET column under the pointer, otherwise the first empty
 * slot. Returns null when both slots are filled and no column is hit.
 */
export function dropSlotForX(x: number, hasReference: boolean, hasTarget: boolean): 'reference' | 'target' | null {
  const refX0 = AXIS_WIDTH
  const tgtX0 = AXIS_WIDTH + TRACK_WIDTH + TRACK_GAP
  if (x >= refX0 && x < refX0 + TRACK_WIDTH) return 'reference'
  if (x >= tgtX0 && x < tgtX0 + TRACK_WIDTH) return 'target'
  if (!hasReference) return 'reference'
  if (!hasTarget) return 'target'
  return null
}

export default function DepthAlignCanvas(props: CanvasProps) {
  const {
    width, height, referenceSeries, targetSeries, warpedValues, warpedDepths, anchors, viewport, tool,
    selectedAnchorId, pending, dropTarget, onViewportChange, onTrackClick, onAnchorMove, onAnchorMoveEnd,
    onAnchorSelect, onAnchorDelete,
  } = props

  const containerRef = useRef<HTMLDivElement | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const [drag, setDrag] = useState<{ anchorId: string; side: 'ref' | 'tgt' } | null>(null)
  const [pan, setPan] = useState<{ startY: number; startViewport: DepthViewport } | null>(null)

  const plotHeight = Math.max(height - PLOT_TOP - PLOT_BOTTOM, 1)
  const span = viewport.base - viewport.top
  const refX0 = AXIS_WIDTH
  const tgtX0 = AXIS_WIDTH + TRACK_WIDTH + TRACK_GAP
  const overlayX0 = AXIS_WIDTH + TRACK_WIDTH * 2 + TRACK_GAP * 2

  const xFor = (x0: number, trackWidth: number, range: { min: number; max: number }) =>
    (value: number) => valueToX(value, range.min, range.max, x0, trackWidth)
  const refRange = niceRange(referenceSeries?.value ?? [])
  const tgtRange = niceRange(targetSeries?.value ?? [])
  const overlayRange = niceRange([...(referenceSeries?.value ?? []), ...(targetSeries?.value ?? [])])

  const refTrackPath = useMemo(() => referenceSeries
    ? curvePath(referenceSeries.depth, referenceSeries.value, viewport, PLOT_TOP, plotHeight, xFor(refX0, TRACK_WIDTH, refRange))
    : '', [referenceSeries, viewport, plotHeight, refRange])
  const tgtTrackPath = useMemo(() => targetSeries
    ? curvePath(targetSeries.depth, targetSeries.value, viewport, PLOT_TOP, plotHeight, xFor(tgtX0, TRACK_WIDTH, tgtRange))
    : '', [targetSeries, viewport, plotHeight, tgtRange])
  const overlayRefPath = useMemo(() => referenceSeries
    ? curvePath(referenceSeries.depth, referenceSeries.value, viewport, PLOT_TOP, plotHeight, xFor(overlayX0, OVERLAY_WIDTH, overlayRange))
    : '', [referenceSeries, viewport, plotHeight, overlayRange])
  const overlayTargetPath = useMemo(() => targetSeries
    ? curvePath(targetSeries.depth, targetSeries.value, viewport, PLOT_TOP, plotHeight, xFor(overlayX0, OVERLAY_WIDTH, overlayRange))
    : '', [targetSeries, viewport, plotHeight, overlayRange])
  const overlayWarpedPath = useMemo(() => (targetSeries && warpedValues.length > 0)
    ? curvePath(warpedDepths.length > 0 ? warpedDepths : (referenceSeries?.depth ?? targetSeries.depth), warpedValues, viewport, PLOT_TOP, plotHeight, xFor(overlayX0, OVERLAY_WIDTH, overlayRange))
    : '', [referenceSeries, targetSeries, warpedDepths, warpedValues, viewport, overlayRange])


  const eventDepth = (clientY: number): number => {
    const rect = svgRef.current?.getBoundingClientRect()
    const svgY = clientY - (rect?.top ?? 0)
    return yToDepth(svgY, viewport, PLOT_TOP, plotHeight)
  }

  // Mouse wheel: plain wheel scrolls the depth (pans up/down, no resize, so
  // the pane keeps its dimensions). Ctrl/Cmd+wheel still zooms. (React's root
  // wheel handling is passive, so we add a non-passive listener and preventDefault.)
  const viewportRef = useRef(viewport)
  viewportRef.current = viewport
  const onViewportChangeRef = useRef(onViewportChange)
  onViewportChangeRef.current = onViewportChange
  const plotHeightRef = useRef(plotHeight)
  plotHeightRef.current = plotHeight
  useEffect(() => {
    const element = containerRef.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const current = viewportRef.current
      if (event.ctrlKey || event.metaKey) {
        const factor = event.deltaY > 0 ? 1.15 : 1 / 1.15
        onViewportChangeRef.current(zoomViewport(current, eventDepth(event.clientY), factor))
        return
      }
      const deltaUnits = event.deltaMode === 1 ? event.deltaY * 16
        : event.deltaMode === 2 ? event.deltaY * 240 : event.deltaY
      const panAmount = (deltaUnits / Math.max(plotHeightRef.current, 1)) * 0.35 * (current.base - current.top)
      onViewportChangeRef.current(panViewport(current, panAmount))
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [])

  // Anchor drag: window listeners so the gesture survives leaving the handle.
  useEffect(() => {
    if (!drag) return
    const onMove = (event: PointerEvent) => {
      const index = anchors.findIndex((anchor) => anchor.id === drag.anchorId)
      if (index < 0) return
      const depth = clampAnchorDepth(anchors, index, drag.side, eventDepth(event.clientY))
      onAnchorMove(drag.anchorId, drag.side, depth)
    }
    const onUp = () => {
      setDrag(null)
      onAnchorMoveEnd()
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  })

  // Pan drag.
  useEffect(() => {
    if (!pan) return
    const onMove = (event: PointerEvent) => {
      const deltaDepth = ((pan.startY - event.clientY) / plotHeight) * span
      onViewportChange(panViewport(pan.startViewport, deltaDepth))
    }
    const onUp = () => setPan(null)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  })

  const handleDown = (anchorId: string, side: 'ref' | 'tgt') => (event: ReactMouseEvent) => {
    if (tool === 'pan') return
    event.stopPropagation()
    onAnchorSelect(anchorId)
    setDrag({ anchorId, side })
  }

  const trackDown = (event: ReactMouseEvent) => {
    if (tool !== 'pan') return
    setPan({ startY: event.clientY, startViewport: viewport })
  }

  const trackClick = (side: TrackSide) => (event: ReactMouseEvent) => {
    if (event.shiftKey) {
      event.stopPropagation()
      onTrackClick(side, eventDepth(event.clientY), true, true)
      return
    }
    if (tool === 'pan') return
    onTrackClick(side, eventDepth(event.clientY), tool === 'add')
  }

  const ticks = Array.from({ length: 6 }, (_, index) => viewport.top + (span * index) / 5)
  const trackRects: Array<{ side: TrackSide; x0: number; label: string; series: CurveSeries | null; color: string }> = [
    { side: 'ref', x0: refX0, label: 'REFERENCE', series: referenceSeries, color: REF_COLOR },
    { side: 'tgt', x0: tgtX0, label: 'TARGET', series: targetSeries, color: TGT_COLOR },
  ]

  return (
    <div ref={containerRef} className="relative" style={{ width, height }}>
      <svg
        ref={svgRef}
        width={width}
        height={height}
        className="select-none"
        style={{ background: '#0F1117', cursor: tool === 'pan' ? (pan ? 'grabbing' : 'grab') : tool === 'add' ? 'crosshair' : 'default' }}
      >
        {trackRects.map((track) => (
          <g key={track.side}>
            <rect
              data-testid={`depth-align-track-${track.side}`}
              x={track.x0}
              y={PLOT_TOP}
              width={TRACK_WIDTH}
              height={plotHeight}
              fill={TRACK_FILL}
              stroke={BORDER_COLOR}
              onPointerDown={trackDown}
              onClick={trackClick(track.side)}
            />
            <rect x={track.x0 + 6} y={8} width={TRACK_WIDTH - 12} height={24} rx={4} fill={track.color} fillOpacity={0.16} />
            <line x1={track.x0 + 10} x2={track.x0 + TRACK_WIDTH - 10} y1={20} y2={20} stroke={track.color} strokeWidth={2} opacity={0.8} />
            <text x={track.x0 + 6} y={14} fill={track.color} fontSize={9} letterSpacing={1} fontWeight={700}>{track.label}</text>
            <text
              x={track.x0 + TRACK_WIDTH / 2}
              y={18}
              fill={track.color}
              fontSize={11}
              fontWeight={600}
              textAnchor="middle"
            >
              {track.series ? track.series.curve_name : 'no curve selected'}
            </text>
            <text x={track.x0 + 10} y={30} fill={track.color} fontSize={9} fontFamily="ui-monospace, monospace">
              {track.series ? niceRange(track.series.value).min.toFixed(1) : ''}
            </text>
            <text x={track.x0 + TRACK_WIDTH / 2} y={30} textAnchor="middle" fill="#94A3B8" fontSize={9} fontFamily="ui-monospace, monospace">
              {track.series ? (track.series.unit || '') : ''}
            </text>
            <text
              x={track.x0 + TRACK_WIDTH - 10}
              y={30}
              textAnchor="end"
              fill={track.color}
              fontSize={9}
              fontFamily="ui-monospace, monospace"
            >
              {track.series ? niceRange(track.series.value).max.toFixed(1) : ''}
            </text>
          </g>
        ))}
        <rect
          data-testid="depth-align-track-overlay"
          x={overlayX0}
          y={PLOT_TOP}
          width={OVERLAY_WIDTH}
          height={plotHeight}
          fill={TRACK_FILL}
          stroke={BORDER_COLOR}
          onPointerDown={trackDown}
          onClick={trackClick('overlay')}
        />
        <rect x={overlayX0 + 6} y={8} width={OVERLAY_WIDTH - 12} height={24} rx={4} fill={TGT_COLOR} fillOpacity={0.12} />
        <line x1={overlayX0 + 10} x2={overlayX0 + OVERLAY_WIDTH - 10} y1={20} y2={20} stroke={TGT_COLOR} strokeWidth={2} opacity={0.7} />
        <text x={overlayX0 + 6} y={14} fill={TGT_COLOR} fontSize={9} letterSpacing={1} fontWeight={700}>OVERLAY</text>
        <text
          x={overlayX0 + OVERLAY_WIDTH / 2}
          y={18}
          fill={TGT_COLOR}
          fontSize={11}
          fontWeight={600}
          textAnchor="middle"
        >
          aligned preview
        </text>
        <text x={overlayX0 + 10} y={30} fill="#94A3B8" fontSize={9} fontFamily="ui-monospace, monospace">
          {referenceSeries && targetSeries ? 'ref vs target' : 'pick curves to compare'}
        </text>

        <g>
          {ticks.map((depth, index) => {
            const y = depthToY(depth, viewport, PLOT_TOP, plotHeight)
            return (
              <g key={index}>
                <line x1={AXIS_WIDTH} x2={LAYOUT_WIDTH} y1={y} y2={y} stroke={GRID_COLOR} strokeWidth={1} />
                <text x={AXIS_WIDTH - 8} y={y + 3} fill="#64748B" fontSize={10} textAnchor="end">
                  {formatDepth(depth, span)}
                </text>
              </g>
            )
          })}
        </g>

        <clipPath id="depth-align-ref-clip"><rect x={refX0} y={PLOT_TOP} width={TRACK_WIDTH} height={plotHeight} /></clipPath>
        <clipPath id="depth-align-tgt-clip"><rect x={tgtX0} y={PLOT_TOP} width={TRACK_WIDTH} height={plotHeight} /></clipPath>
        <clipPath id="depth-align-overlay-clip"><rect x={overlayX0} y={PLOT_TOP} width={OVERLAY_WIDTH} height={plotHeight} /></clipPath>

        {referenceSeries && (
          <path
            data-testid="depth-align-ref-curve"
            d={refTrackPath}
            fill="none" stroke={REF_COLOR} strokeWidth={1.2} clipPath="url(#depth-align-ref-clip)"
          />
        )}
        {targetSeries && (
          <path
            data-testid="depth-align-target-curve"
            d={tgtTrackPath}
            fill="none" stroke={TGT_COLOR} strokeWidth={1.2} clipPath="url(#depth-align-tgt-clip)"
          />
        )}
        {referenceSeries && (
          <path
            d={overlayRefPath}
            fill="none" stroke={REF_COLOR} strokeWidth={1.2} opacity={1} clipPath="url(#depth-align-overlay-clip)"
          />
        )}
        {targetSeries && warpedValues.length === 0 && (
          <path
            data-testid="depth-align-overlay-curve"
            d={overlayTargetPath}
            fill="none" stroke={TGT_COLOR} strokeWidth={1.2} opacity={0.75} clipPath="url(#depth-align-overlay-clip)"
          />
        )}
        {targetSeries && warpedValues.length > 0 && (
          <path
            data-testid="depth-align-overlay-curve"
            d={overlayWarpedPath}
            fill="none" stroke={TGT_COLOR} strokeWidth={1.2} clipPath="url(#depth-align-overlay-clip)"
          />
        )}

        {dropTarget && (() => {
          const isReference = dropTarget === 'reference'
          const x0 = isReference ? refX0 : tgtX0
          const hasCurve = Boolean(isReference ? referenceSeries : targetSeries)
          return (
            <g pointerEvents="none" data-testid="depth-align-drop-highlight">
              <rect x={x0} y={PLOT_TOP} width={TRACK_WIDTH} height={plotHeight} fill="#3B82F6" opacity={0.08} />
              <rect
                x={x0 + 0.75}
                y={PLOT_TOP + 0.75}
                width={TRACK_WIDTH - 1.5}
                height={plotHeight - 1.5}
                fill="none"
                stroke="#3B82F6"
                strokeWidth={1.5}
                strokeDasharray="6 4"
              />
              <text x={x0 + TRACK_WIDTH / 2} y={PLOT_TOP + 18} textAnchor="middle" fill="#3B82F6" fontSize={11} fontWeight={600}>
                Drop to {hasCurve ? 'replace' : 'set'} {isReference ? 'REFERENCE' : 'TARGET'}
              </text>
            </g>
          )
        })()}

        {anchors.map((anchor) => {
          const isSelected = anchor.id === selectedAnchorId
          const refY = depthToY(anchor.refDepth, viewport, PLOT_TOP, plotHeight)
          const tgtY = depthToY(anchor.tgtDepth, viewport, PLOT_TOP, plotHeight)
          return (
            <g key={anchor.id}>
              {pending === null && (
                <>
                  <line x1={refX0} x2={refX0 + TRACK_WIDTH} y1={refY} y2={refY} stroke={REF_COLOR} opacity={0.5} strokeDasharray="4 3" />
                  <line x1={tgtX0} x2={tgtX0 + TRACK_WIDTH} y1={tgtY} y2={tgtY} stroke={TGT_COLOR} opacity={0.5} strokeDasharray="4 3" />
                  <line x1={refX0 + TRACK_WIDTH} x2={tgtX0} y1={refY} y2={tgtY} stroke={TGT_COLOR} opacity={0.35} strokeDasharray="3 3" />
                </>
              )}
              {(['ref', 'tgt'] as TrackSide[]).map((side) => {
                const x = side === 'ref' ? refX0 + TRACK_WIDTH / 2 : tgtX0 + TRACK_WIDTH / 2
                const y = side === 'ref' ? refY : tgtY
                return (
                  <circle
                    key={side}
                    data-testid={`depth-align-handle-${side}-${anchor.id}`}
                    cx={x}
                    cy={y}
                    r={HANDLE_RADIUS}
                    fill={side === 'ref' ? REF_COLOR : TGT_COLOR}
                    stroke={isSelected ? '#FFFFFF' : '#0B0F14'}
                    strokeWidth={isSelected ? 2 : 1}
                    style={{ cursor: tool === 'pan' ? 'grab' : 'ns-resize' }}
                    onPointerDown={handleDown(anchor.id, side as 'ref' | 'tgt')}
                    onContextMenu={(event) => { event.preventDefault(); onAnchorDelete(anchor.id) }}
                  />
                )
              })}
            </g>
          )
        })}

        {anchors.map((anchor) => {
          const overlayY = depthToY(anchor.tgtDepth, viewport, PLOT_TOP, plotHeight)
          return (
            <g key={`overlay-${anchor.id}`}>
              {pending === null && (
                <line
                  x1={overlayX0}
                  x2={overlayX0 + OVERLAY_WIDTH}
                  y1={overlayY}
                  y2={overlayY}
                  stroke={REF_COLOR}
                  opacity={0.45}
                  strokeDasharray="4 3"
                />
              )}
              <circle
                key="overlay-handle"
                data-testid={`depth-align-handle-overlay-${anchor.id}`}
                cx={overlayX0 + OVERLAY_WIDTH / 2}
                cy={overlayY}
                r={HANDLE_RADIUS}
                fill={REF_COLOR}
                stroke={selectedAnchorId === anchor.id ? '#FFFFFF' : '#0B0F14'}
                strokeWidth={selectedAnchorId === anchor.id ? 2 : 1}
                style={{ cursor: tool === 'pan' ? 'grab' : 'ns-resize' }}
                onPointerDown={handleDown(anchor.id, 'tgt')}
                onContextMenu={(event) => { event.preventDefault(); onAnchorDelete(anchor.id) }}
              />
            </g>
          )
        })}

        {pending && (
          <g data-testid="depth-align-pending">
            <line
              x1={pending.side === 'ref' ? refX0 : tgtX0}
              x2={(pending.side === 'ref' ? refX0 : tgtX0) + TRACK_WIDTH}
              y1={depthToY(pending.depth, viewport, PLOT_TOP, plotHeight)}
              y2={depthToY(pending.depth, viewport, PLOT_TOP, plotHeight)}
              stroke="#FFFFFF" opacity={0.7} strokeDasharray="6 4"
            />

          </g>
        )}

        {anchors.length === 0 && pending === null && (referenceSeries || targetSeries) && (
          <text x={AXIS_WIDTH + 8} y={PLOT_TOP + 18} fill="#64748B" fontSize={11}>
            Add tie points: click the reference track, then the matching depth on the target track.
          </text>
        )}
      </svg>
    </div>
  )
}
