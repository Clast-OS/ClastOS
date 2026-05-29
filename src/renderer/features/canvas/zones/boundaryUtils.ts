import type { BoundaryHit, DragBoundary, ZoneTrackView } from './types';
import { zoneSlots } from './slotUtils';
import { zoneViewMath } from './viewUtils';

const SNAP_PX = 10;

function findBoundaryHit(view: ZoneTrackView, localY: number): BoundaryHit | null {
    const slots = zoneSlots.topLevelSlots(view.slots);
    for (let index = 0; index < slots.length - 1; index += 1) {
        const topSlot = slots[index];
        const bottomSlot = slots[index + 1];
        if (!topSlot.zone_name && !bottomSlot.zone_name) continue;
        if (Math.abs(localY - zoneViewMath.toBodyY(view, topSlot.base_md)) <= SNAP_PX) {
            return { md: topSlot.base_md, topSlotId: topSlot.id, bottomSlotId: bottomSlot.id };
        }
    }
    return null;
}

function findSnapMd(view: ZoneTrackView, localY: number) {
    let match: number | null = null;
    let best = SNAP_PX + 1;
    zoneSlots.namedSlots(view.slots).forEach((slot) => {
        [slot.top_md, slot.base_md].forEach((md) => {
            const distance = Math.abs(localY - zoneViewMath.toBodyY(view, md));
            if (distance <= SNAP_PX && distance < best) { best = distance; match = md; }
        });
    });
    return match;
}

const toDragBoundary = (view: ZoneTrackView, boundary: BoundaryHit): DragBoundary => ({
    ...boundary,
    trackId: view.track.trackId,
    panelId: view.panelId,
    currentMd: boundary.md,
});

export const zoneBoundaries = { findBoundaryHit, findSnapMd, toDragBoundary };
