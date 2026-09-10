import type { MappingRow } from '../types';

export const getStoredMappingRows = (
  storedMapping: Array<Record<string, unknown>>,
): MappingRow[] =>
  storedMapping.map((entry) => ({
    source_column: String(entry.source_column ?? ''),
    measurement: (entry.measurement as string | null | undefined) ?? null,
    pwls_guid: (entry.pwls_guid as string | null | undefined) ?? null,
    canonical_unit: (entry.canonical_unit as string | null | undefined) ?? null,
    confidence: Number(entry.confidence ?? 1),
    resolved_via: String(entry.resolved_via ?? 'exact:seed'),
    user_choice: (entry.measurement as string | null | undefined) ?? null,
    approved: true,
  }));
