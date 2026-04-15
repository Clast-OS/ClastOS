export interface ZoneSlot {
  id: string
  dataset_id: string
  parent_slot_id: string | null
  ord: number
  top_md: number
  base_md: number
  zone_name: string | null
  color: string | null
  notes: string | null
}

export interface ZoneDatasetMeta {
  id: string
  well_id: string
  name: string
  kind: string
  envelope_top_md: number
  envelope_base_md: number
  description: string | null
  color_palette: string | null
  created_at: string
  updated_at: string
}

export interface ZoneDataset extends ZoneDatasetMeta {
  seq: number
  slots: ZoneSlot[]
}

export interface ZoneEditOp {
  op: string
  [key: string]: unknown
}

export interface ZoneEditResult {
  dataset_id: string
  new_seq: number
  slot_count: number
  slots: ZoneSlot[]
}
