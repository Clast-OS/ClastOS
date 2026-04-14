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

export type ScopeQueryPatch = (patch: ScopeQuery) => void

export const SCOPE_CARD_CLS = 'space-y-3 rounded-[6px] border border-[#1E2530] bg-[#0F1117] p-3'
export const SCOPE_INPUT_CLS = 'w-full rounded-[6px] border border-[#1E2530] bg-[#0D1117] px-3 py-2 text-sm text-slate-200'
export const SCOPE_LABEL_CLS = 'text-[11px] uppercase tracking-widest text-slate-500'

export const splitScopeList = (value: string) => value.split(',').map((item) => item.trim()).filter(Boolean)
export const joinScopeList = (value: string[] | undefined) => (value ?? []).join(', ')
