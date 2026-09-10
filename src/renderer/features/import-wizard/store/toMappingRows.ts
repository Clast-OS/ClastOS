import type { MappingRow, ResolvedColumn } from '../types';

export const toMappingRows = (results: ResolvedColumn[]): MappingRow[] =>
  results.map((result) => ({
    ...result,
    user_choice: result.measurement,
    approved: result.confidence >= 0.95 && !!result.measurement,
  }));
