/**
 * Thin client for the ImportWizard backend endpoints.
 *
 * Wraps `fetchBackend` so callers don't have to repeat the JSON parse +
 * error-narrowing dance. All functions throw `BackendRequestError` on
 * non-2xx — let it bubble up to the store, which converts it to a UI
 * error state.
 */
import { fetchBackend } from '../../lib/fetchBackend';
import type {
  InventoryCounts,
  MeasurementOption,
  PwlsBrowseResponse,
  ResolveColumnsResponse,
} from './types';

const json = async <T>(res: Response): Promise<T> => (await res.json()) as T;

export const fetchInventory = async (): Promise<InventoryCounts> =>
  fetchBackend('/project/inventory').then(json<InventoryCounts>);

export const fetchInventoryPreview = async (filters: {
  well_ids?: string[];
  field_ids?: string[];
  dataset_ids?: string[];
  measurements?: string[];
}): Promise<InventoryCounts & { filters_applied?: Record<string, unknown> }> =>
  fetchBackend('/project/inventory/preview', {
    method: 'POST',
    body: JSON.stringify(filters),
  }).then(json<InventoryCounts & { filters_applied?: Record<string, unknown> }>);

export const fetchMeasurements = async (): Promise<MeasurementOption[]> =>
  fetchBackend('/measurements').then(json<MeasurementOption[]>);

export const browsePwls = async (
  parent?: string,
  search?: string,
  limit = 500,
): Promise<PwlsBrowseResponse> => {
  const q = new URLSearchParams();
  if (parent) q.set('parent', parent);
  if (search) q.set('search', search);
  q.set('limit', String(limit));
  return fetchBackend(`/pwls/browse?${q.toString()}`).then(json<PwlsBrowseResponse>);
};

export const resolveColumns = async (payload: {
  columns: string[];
  dataset_type?: string;
  lab_vendor?: string;
}): Promise<ResolveColumnsResponse> =>
  fetchBackend('/resolve/columns', {
    method: 'POST',
    body: JSON.stringify(payload),
  }).then(json<ResolveColumnsResponse>);

export const lookupFingerprint = async (columns: string[]): Promise<{
  hit: boolean;
  dataset_type?: string;
  stored_mapping?: Array<Record<string, unknown>>;
  import_count?: number;
}> =>
  fetchBackend('/import/fingerprint', {
    method: 'POST',
    body: JSON.stringify({ columns }),
  }).then(
    json<{
      hit: boolean;
      dataset_type?: string;
      stored_mapping?: Array<Record<string, unknown>>;
      import_count?: number;
    }>,
  );

export const validateImport = async (payload: unknown): Promise<ValidationReport> =>
  fetchBackend('/import/validate', {
    method: 'POST',
    body: JSON.stringify(payload),
  }).then(json<ValidationReport>);

export const learnAlias = async (payload: {
  raw_name: string;
  measurement: string;
  dataset_type?: string;
  lab_vendor?: string;
  added_by?: string;
}): Promise<Record<string, unknown>> =>
  fetchBackend('/resolve/learn', {
    method: 'POST',
    body: JSON.stringify(payload),
  }).then(json<Record<string, unknown>>);

export interface WellLite {
  well_id: string;
  well_name: string;
}

export const fetchWells = async (): Promise<WellLite[]> =>
  fetchBackend('/projects/wells')
    .then(json<{ wells?: WellLite[] }>)
    .then((payload) => payload.wells || []);

export interface ValidationReport {
  per_column: Record<string, {
    measurement?: string | null;
    bounds?: [number, number] | null;
    suspect_count: number;
    null_count: number;
    total: number;
  }>;
  suspect_rows: number;
  total_rows: number;
}
