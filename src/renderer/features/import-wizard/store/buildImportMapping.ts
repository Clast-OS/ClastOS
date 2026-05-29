import type { MappingRow } from '../types';

export const buildImportMapping = (
  rows: MappingRow[],
  rejectMode: 'preserve' | 'mark_rejected' = 'preserve',
) =>
  rows.map((row) => ({
    source_column: row.source_column,
    measurement: !row.rejected ? row.user_choice ?? row.measurement : null,
    pwls_guid: row.pwls_guid,
    canonical_unit: row.canonical_unit,
    source_unit: null,
    confidence: row.confidence,
    resolved_via:
      rejectMode === 'mark_rejected' && row.rejected
        ? 'rejected'
        : row.resolved_via ?? 'unresolved',
  }));
