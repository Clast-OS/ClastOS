import type { ZoneEditOp } from '../types/zoneTypes'

export function buildResizeBoundaryOp(
  topSlotId: string,
  bottomSlotId: string,
  newMd: number,
): ZoneEditOp {
  return { op: 'resize_boundary', top_slot_id: topSlotId, bottom_slot_id: bottomSlotId, new_md: newMd }
}

export function buildSplitOp(slotId: string, splitMd: number): ZoneEditOp {
  return { op: 'split', slot_id: slotId, split_md: splitMd }
}

export function buildMergeOp(slotIds: string[]): ZoneEditOp {
  return { op: 'merge', slot_ids: slotIds }
}

export function buildRenameOp(slotId: string, zoneName: string | null): ZoneEditOp {
  return { op: 'rename', slot_id: slotId, zone_name: zoneName }
}

export function buildRecolorOp(slotId: string, color: string): ZoneEditOp {
  return { op: 'recolor', slot_id: slotId, color }
}

export function buildCreateSubzonesOp(
  parentSlotId: string,
  boundaries: number[],
  names?: string[],
): ZoneEditOp {
  return { op: 'create_subzones', parent_slot_id: parentSlotId, boundaries, names: names ?? null }
}

export function buildCollapseSubzonesOp(parentSlotId: string): ZoneEditOp {
  return { op: 'collapse_subzones', parent_slot_id: parentSlotId }
}
