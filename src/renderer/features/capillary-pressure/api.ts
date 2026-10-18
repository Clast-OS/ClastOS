import { fetchBackend } from '../../lib/fetchBackend';

const json = async <T>(res: Response): Promise<T> => (await res.json()) as T;

export interface CpSample {
  sample_name: string;
  depth_m: number | null;
  raw_columns: string[];
  raw_rows: string[][];
  metadata: Record<string, unknown>;
  curve_points: { pc_psia?: number; sw_frac?: number; pc?: number; sw?: number }[];
  pc_col?: number;
  sw_col?: number;
  row_count: number;
}

export interface CpAnalyzeResult {
  vault_file_path: string;
  project_path: string;
  parser_result: {
    file_type: string;
    measurement_type: string | null;
    confidence: number;
    samples: CpSample[];
    warnings: string[];
  };
}

export interface CpCommitResult {
  dataset_id: string;
  measurement_type: string;
  sample_count: number;
  point_count: number;
  well_id?: string | null;
  well_name?: string | null;
  well_created?: boolean;
  derived_dataset_id?: string | null;
  porosity_curve_id?: string | null;
  permeability_curve_id?: string | null;
}

export const analyzeCapillary = async (payload: { vault_file_path: string; project_path?: string }): Promise<CpAnalyzeResult> =>
  fetchBackend('/capillary/analyze', { method: 'POST', body: JSON.stringify(payload) }).then(json<CpAnalyzeResult>);

export const commitCapillary = async (payload: { vault_file_path: string; project_path?: string; well_id?: string; name?: string }): Promise<CpCommitResult> =>
  fetchBackend('/capillary/commit', { method: 'POST', body: JSON.stringify(payload) }).then(json<CpCommitResult>);

export const analyzeUpload = async (filename: string, contentB64: string, pcCol?: number, swCol?: number) =>
  fetchBackend('/capillary/analyze-upload', { method: 'POST', body: JSON.stringify({ filename, content_b64: contentB64, pc_col: pcCol, sw_col: swCol }) }).then(json<any>);

export const commitUpload = async (tempId: string, wellId?: string, name?: string, projectId?: string): Promise<CpCommitResult> =>
  fetchBackend('/capillary/commit-upload', { method: 'POST', body: JSON.stringify({ temp_id: tempId, well_id: wellId, name, project_id: projectId }) }).then(json<CpCommitResult>);

export const deleteWellDataset = async (datasetId: string): Promise<{ deleted: boolean }> =>
  fetchBackend(`/capillary/datasets/${encodeURIComponent(datasetId)}`, { method: 'DELETE' }).then(json<{ deleted: boolean }>);

export interface CpWellPoint {
  index: number;
  pc: number | null;
  sw: number | null;
  raw: unknown[] | null;
}

export interface CpWellSample {
  sample_id: string;
  sample_name: string;
  depth_m: number | null;
  porosity: number | null;
  permeability_md: number | null;
  metadata: Record<string, unknown>;
  points: CpWellPoint[];
}

export interface CpWellDataset {
  dataset_id: string;
  name: string;
  measurement_type: string;
  created_at?: string | null;
  source_file?: string | null;
  samples: CpWellSample[];
}

export const fetchWellDatasets = async (wellId: string): Promise<{ well_id: string; datasets: CpWellDataset[] }> =>
  fetchBackend(`/capillary/wells/${encodeURIComponent(wellId)}/datasets`).then(json<{ well_id: string; datasets: CpWellDataset[] }>);