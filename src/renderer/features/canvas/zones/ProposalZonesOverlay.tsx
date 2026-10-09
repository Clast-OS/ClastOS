import { HEADER_HEIGHT } from '../../canvas-engine/DepthTrack'
import { usePendingProposals } from '../../agent/proposals/useProposalStore'
import { zoneViewMath } from './viewUtils'
import type { ZoneTrackView } from './types'

interface Props {
  views: ZoneTrackView[]
}

/** Proposed zone intervals rendered in agent purple over matching zones tracks.
 * Purely visual: accepting writes a real zone dataset, never this overlay. */
export function ProposalZonesOverlay({ views }: Props) {
  const pending = usePendingProposals()
  if (pending.length === 0) return null
  return (
    <>
      {views.flatMap((view) => {
        const wellId = view.track.zoneWellId ?? null
        if (!wellId) return []
        return pending
          .filter((proposal) => proposal.kind === 'zones' && proposal.well_id === wellId)
          .flatMap((proposal) =>
            proposal.payload.zones.map((zone) => {
              const top = zoneViewMath.toBodyY(view, zone.top_md)
              const height = Math.max((zone.base_md - zone.top_md) * view.pixelsPerUnit, 2)
              return (
                <div
                  key={`${proposal.proposal_id}:${zone.name}:${zone.top_md}`}
                  className="absolute z-10 pointer-events-none"
                  style={{ left: view.x, top: HEADER_HEIGHT, width: view.width, height: view.height }}
                  title={`${proposal.title} — ${zone.name}`}
                >
                  <div
                    className="absolute left-[4px] right-[4px] rounded-[6px] border border-[#8B5CF6]/70 bg-[#8B5CF6]/20 px-2 py-1"
                    style={{ top: `${top}px`, height: `${height}px` }}
                  >
                    <div className="text-[10px] text-white font-medium truncate">{zone.name}</div>
                  </div>
                </div>
              )
            }),
          )
      })}
    </>
  )
}
