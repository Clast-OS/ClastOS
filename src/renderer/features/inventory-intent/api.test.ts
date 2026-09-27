// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { activateIntent, getIntent, getIntentVocabulary, listIntents, previewIntent, saveIntent } from './api';
import type { IntentSpec } from './types';

const SPEC: IntentSpec = {
  id: 'load-porosity-suite',
  name: 'Load the porosity suite',
  description: '',
  action: 'load',
  on_shortfall: 'partial_load',
  sources: { root: '/Volumes/archive', asset_kinds: [], extensions: ['las'], exclude_extensions: [] },
  scope: { wells: ['all'] },
  targets: [{ kind: 'measurement', codes: ['gamma_ray'], match: 'any' }],
  constraints: { min_valid_pct: null, depth_from: null, depth_to: null },
};

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

const stubElectron = () => {
  vi.stubGlobal('window', { ...window, electronAPI: { getBackendPort: async () => 8000 } });
};

const stubFetch = (payload: unknown) => {
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
    new Response(JSON.stringify(payload), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

it('declares each endpoint against the backend router', async () => {
  stubElectron();
  const fetchMock = stubFetch({});
  await listIntents();
  await getIntent('load-porosity-suite');
  await getIntentVocabulary();
  await getIntentVocabulary('src-1');
  await previewIntent('load-porosity-suite');
  await saveIntent(SPEC);
  await activateIntent('load-porosity-suite');
  await activateIntent(null);
  const urls = fetchMock.mock.calls.map((call) => {
    const init = call[1] as RequestInit | undefined;
    return `${init?.method ?? 'GET'} ${call[0]}`;
  });
  expect(urls).toEqual([
    'GET http://127.0.0.1:8000/intents',
    'GET http://127.0.0.1:8000/intents/load-porosity-suite',
    'GET http://127.0.0.1:8000/intents/vocabulary',
    'GET http://127.0.0.1:8000/intents/vocabulary?source_id=src-1',
    'POST http://127.0.0.1:8000/intents/load-porosity-suite/preview',
    'POST http://127.0.0.1:8000/intents',
    'POST http://127.0.0.1:8000/intents/active',
    'POST http://127.0.0.1:8000/intents/active',
  ]);
});

it('sends the whole intent document on save', async () => {
  stubElectron();
  const fetchMock = stubFetch({ id: SPEC.id, path: '/p/Intents/load-porosity-suite.intent.json' });
  await saveIntent(SPEC);
  const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
  expect(body).toEqual(SPEC);
});

it('sends a null intent id to clear the active intent', async () => {
  stubElectron();
  const fetchMock = stubFetch({ status: 'cleared' });
  await activateIntent(null);
  const init = fetchMock.mock.calls[0][1] as RequestInit | undefined;
  expect(init?.body).toBe('{"intent_id":null}');
});

it('surfaces the backend validation message on a rejected intent', async () => {
  stubElectron();
  vi.stubGlobal('fetch', vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
    new Response(
      JSON.stringify({ detail: 'Document evidence can be reported or staged, but not loaded.' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } },
    )));
  await expect(saveIntent({ ...SPEC, targets: [{ kind: 'evidence_topic', codes: ['core_data'], match: 'any' }] }))
    .rejects.toThrow(/not loaded/);
});
