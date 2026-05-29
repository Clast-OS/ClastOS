import { DEFAULT_PALETTE } from '../../features/wellCanvas/trackTypes/zonesSlotColors';
import type { ZoneDataset, ZoneEditOp, ZoneSlot } from '../../features/wellCanvas/types/zoneTypes';

const EPS = 1e-6;
const topLevelSlots = (slots: ZoneSlot[]) => slots.filter((slot) => slot.parent_slot_id === null).sort((a, b) => a.top_md - b.top_md);
const namedSlots = (slots: ZoneSlot[]) => topLevelSlots(slots).filter((slot) => Boolean(slot.zone_name));
const sameDepth = (a: number, b: number) => Math.abs(a - b) <= EPS;
const overlaps = (aTop: number, aBase: number, bTop: number, bBase: number) => Math.min(aBase, bBase) - Math.max(aTop, bTop) > EPS;

function findContainingSlot(slots: ZoneSlot[], md: number) {
    return topLevelSlots(slots).find((slot) => md > slot.top_md + EPS && md < slot.base_md - EPS) ?? null;
}

function buildRenameOps(dataset: ZoneDataset, forceNamedIds: Set<string>, fillGaps: boolean): ZoneEditOp[] {
    let index = 0;
    return topLevelSlots(dataset.slots).flatMap((slot) => {
        const shouldName = fillGaps || forceNamedIds.has(slot.id) || Boolean(slot.zone_name);
        const nextName = shouldName ? `Zone ${++index}` : null;
        const nextColor = shouldName ? DEFAULT_PALETTE[(index - 1) % DEFAULT_PALETTE.length] : null;
        const ops: ZoneEditOp[] = [];
        if (slot.zone_name !== nextName) ops.push({ op: 'rename', slot_id: slot.id, zone_name: nextName });
        if (nextColor && slot.color !== nextColor) ops.push({ op: 'recolor', slot_id: slot.id, color: nextColor });
        return ops;
    });
}

function canCreateZone(dataset: ZoneDataset, topMd: number, baseMd: number) {
    namedSlots(dataset.slots).forEach((slot) => {
        if (overlaps(topMd, baseMd, slot.top_md, slot.base_md)) throw new Error('Zones cannot overlap existing zones.');
    });
}

export const zoneSlots = { EPS, topLevelSlots, namedSlots, sameDepth, overlaps, findContainingSlot, buildRenameOps, canCreateZone };
