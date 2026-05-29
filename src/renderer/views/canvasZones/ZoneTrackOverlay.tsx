import { HEADER_HEIGHT } from '../../features/canvas-engine/DepthTrack';
import { DEFAULT_PALETTE } from '../../features/wellCanvas/trackTypes/zonesSlotColors';
import type { ZoneTrackView } from './types';
import { zoneSlots } from './slotUtils';
import { zoneViewMath } from './viewUtils';

interface Props {
    view: ZoneTrackView;
    activeBoundaryMd: number | null;
    isActiveTrack: boolean;
    pendingMd: number | null;
}

export function ZoneTrackOverlay({ view, activeBoundaryMd, isActiveTrack, pendingMd }: Props) {
    return <div className="absolute z-10 pointer-events-none" style={{ left: view.x, top: HEADER_HEIGHT, width: view.width, height: view.height }}>
        {zoneSlots.topLevelSlots(view.slots).filter((slot) => slot.zone_name).map((slot, index) => <div
            key={slot.id}
            className="absolute left-[4px] right-[4px] rounded-[6px] border border-white/20 bg-white/10 px-2 py-1"
            style={{ top: `${zoneViewMath.toBodyY(view, slot.top_md)}px`, height: `${Math.max((slot.base_md - slot.top_md) * view.pixelsPerUnit, 2)}px`, backgroundColor: `${(slot.color ?? DEFAULT_PALETTE[index % DEFAULT_PALETTE.length])}66` }}>
            <div className="text-[10px] text-white font-medium truncate">{slot.zone_name}</div>
        </div>)}
        {isActiveTrack && activeBoundaryMd !== null && <div className="absolute right-2 h-3 w-3 rotate-45 border border-[#34D399] bg-[#34D399]/25" style={{ top: `${zoneViewMath.toBodyY(view, activeBoundaryMd) - 6}px` }} />}
        {!view.track.zoneDatasetId && isActiveTrack && <div className="absolute inset-x-2 top-3 rounded-[6px] border border-dashed border-[#34D399]/60 bg-[#052E2B]/80 px-2 py-2 text-[11px] text-[#D1FAE5]">
            {pendingMd === null ? 'Click the first zone edge.' : 'Click the second edge to create the zone.'}
        </div>}
    </div>;
}
