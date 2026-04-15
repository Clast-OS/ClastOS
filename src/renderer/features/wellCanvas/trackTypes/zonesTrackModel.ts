import type { ZoneSlot } from '../types/zoneTypes'

export interface ZonesTrack {
  trackId: string
  trackType: 'zones'
  width: number
  datasetId: string
  datasetName: string
  wellId: string
  slots: ZoneSlot[]
  showLabels: boolean
  showSubzones: boolean
  hoverSlotId: string | null
}

export function makeZonesTrack(
  trackId: string,
  datasetId: string,
  datasetName: string,
  wellId: string,
  slots: ZoneSlot[] = [],
): ZonesTrack {
  return {
    trackId,
    trackType: 'zones',
    width: 80,
    datasetId,
    datasetName,
    wellId,
    slots,
    showLabels: true,
    showSubzones: true,
    hoverSlotId: null,
  }
}
