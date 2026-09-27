import { fetchBackendJson } from '../../lib/backendClient';
import type { IntentListResponse, IntentPlan, IntentSpec, IntentVocabulary } from './types';

export const listIntents = async (): Promise<IntentListResponse> =>
  fetchBackendJson<IntentListResponse>('/intents');

export const getIntentVocabulary = async (sourceId?: string | null): Promise<IntentVocabulary> =>
  fetchBackendJson<IntentVocabulary>(
    `/intents/vocabulary${sourceId ? `?source_id=${encodeURIComponent(sourceId)}` : ''}`,
  );

export const getIntent = async (intentId: string): Promise<{ id: string; spec: IntentSpec }> =>
  fetchBackendJson<{ id: string; spec: IntentSpec }>(`/intents/${encodeURIComponent(intentId)}`);

export const previewIntent = async (
  intentId: string,
  sourceId?: string | null,
): Promise<IntentPlan> =>
  fetchBackendJson<IntentPlan>(
    `/intents/${encodeURIComponent(intentId)}/preview${sourceId ? `?source_id=${encodeURIComponent(sourceId)}` : ''}`,
    { method: 'POST' },
  );

export const saveIntent = async (spec: IntentSpec): Promise<{ id: string; path: string }> =>
  fetchBackendJson<{ id: string; path: string }>('/intents', {
    method: 'POST',
    body: JSON.stringify(spec),
  });

export const activateIntent = async (intentId: string | null): Promise<{ status: string }> =>
  fetchBackendJson<{ status: string }>('/intents/active', {
    method: 'POST',
    body: JSON.stringify({ intent_id: intentId }),
  });
