import { fetchBackendJson } from './backendClient';


export interface FormationTop {
    top_id: string;
    formation_name: string;
    top_depth_md: number;
    base_depth_md: number | null;
    group_name: string | null;
    lithology: string | null;
    confidence: 'high' | 'medium' | 'low';
    method: string | null;
    notes: string | null;
    interpretation_date: string;
}


export interface FormationSummary {
    formation_name: string;
    group_name: string | null;
}


export interface ImportResult {
    imported: number;
    errors: string[];
}


export interface ImportRequest {
    well_id: string;
    csv_content: string;
    formation_column?: string;
    depth_column?: string;
    well_name?: string;
}

export interface FormationTopsResponse {
    formation_tops: Array<{
        depth: number;
        formation_name: string;
    }>;
}


export const formationTopsApi = {
    importFormationTops: async (req: ImportRequest): Promise<ImportResult> => {
        return fetchBackendJson<ImportResult>('/formation-tops/import', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(req),
        });
    },

    getFormationTops: async (wellId: string, signal?: AbortSignal): Promise<FormationTopsResponse> => {
        return fetchBackendJson<FormationTopsResponse>(`/formation-tops/${encodeURIComponent(wellId)}`, { signal });
    },

    getAllFormations: async (): Promise<FormationSummary[]> => {
        return fetchBackendJson<FormationSummary[]>('/formation-tops');
    },

    deleteFormationTop: async (topId: string): Promise<{ deleted: boolean }> => {
        return fetchBackendJson<{ deleted: boolean }>(`/formation-tops/${encodeURIComponent(topId)}`, {
            method: 'DELETE',
        });
    },
};
