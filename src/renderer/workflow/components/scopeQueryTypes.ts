export interface ScopeZone {
  id: string
  name: string
  top_md: number | null
  base_md: number | null
}

export interface ScopeQuery {
  wells?: {
    ids?: string[]
    name_in?: string[]
    name_like?: string
    field_in?: string[]
    operator_in?: string[]
    basin_in?: string[]
  }
  datasets?: { name_in?: string[]; name_like?: string; type_in?: string[] }
  curves?: {
    mnemonics?: string[]
    measurement_in?: string[]
    quantity_type_in?: string[]
    require_all?: boolean
  }
  zones?: { names?: string[] }
  zone_mode?: 'full_dataset' | 'zones'
  zone_dataset_name?: string
  zone_names?: string[]
}
