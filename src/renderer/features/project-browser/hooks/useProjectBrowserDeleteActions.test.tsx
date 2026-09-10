// @vitest-environment jsdom
import { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';
import type { DeleteConfirm } from '../types';
import { useProjectBrowserDeleteActions } from './useProjectBrowserDeleteActions';

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => { document.body.innerHTML = ''; (globalThis as any).fetch = undefined; (window as any).electronAPI = undefined; });

it('clears a zone through the zonation edit API', async () => {
  const host = document.createElement('div');
  const root = createRoot(host);
  let refreshCount = 0;
  let deleteConfirmValue: DeleteConfirm | null | undefined;
  let selectedNodeValue: string | null | undefined;
  const refresh = () => { refreshCount += 1; };
  const setDeleteConfirm = (value: DeleteConfirm | null) => { deleteConfirmValue = value; };
  const setSelectedNode = (value: string | null) => { selectedNodeValue = value; };
  let handleDelete: ((confirm: DeleteConfirm) => Promise<void>) | null = null;
  (window as any).electronAPI = { getBackendPort: async () => 4321 };
  const fetchCalls: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
  (globalThis as any).fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    fetchCalls.push({ input, init });
    if (fetchCalls.length === 1) return { ok: true, json: async () => ({ seq: 7 }) };
    return { ok: true, json: async () => ({}) };
  };
  function Harness() {
    const actions = useProjectBrowserDeleteActions(setDeleteConfirm, setSelectedNode, refresh, []);
    useEffect(() => { handleDelete = actions.handleDelete; }, [actions.handleDelete]);
    return null;
  }
  await act(async () => root.render(<Harness />));
  await act(async () => handleDelete?.({ type: 'zone', name: 'Zone A', id: 'zone-1', nodeId: 'zone|dataset-1|zone-1', datasetId: 'dataset-1' }));
  expect(fetchCalls[0]).toEqual({ input: 'http://127.0.0.1:4321/zones/datasets/dataset-1' });
  expect(fetchCalls[1]).toEqual({
    input: 'http://127.0.0.1:4321/zones/datasets/dataset-1/edit',
    init: {
      method: 'POST',
      body: JSON.stringify({ ops: [{ op: 'rename', slot_id: 'zone-1', zone_name: null }], base_seq: 7 }),
      headers: { 'Content-Type': 'application/json' },
    },
  });
  expect(refreshCount).toBe(1);
  expect(deleteConfirmValue).toBe(null);
  expect(selectedNodeValue).toBe(null);
  await act(async () => root.unmount());
});

it('deletes a saved workflow through the workflow API', async () => {
  const host = document.createElement('div');
  const root = createRoot(host);
  let refreshCount = 0;
  const refresh = () => { refreshCount += 1; };
  let selectedNodeValue: string | null | undefined;
  const setDeleteConfirm = () => {};
  const setSelectedNode = (value: string | null) => { selectedNodeValue = value; };
  let handleDelete: ((confirm: DeleteConfirm) => Promise<void>) | null = null;
  (window as any).electronAPI = { getBackendPort: async () => 4321 };
  const fetchCalls: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
  (globalThis as any).fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    fetchCalls.push({ input, init });
    return { ok: true, text: async () => '' };
  };
  function Harness() {
    const actions = useProjectBrowserDeleteActions(setDeleteConfirm as never, setSelectedNode, refresh, []);
    useEffect(() => { handleDelete = actions.handleDelete; }, [actions.handleDelete]);
    return null;
  }
  await act(async () => root.render(<Harness />));
  await act(async () => handleDelete?.({ type: 'workflow', name: 'Workflow A', id: 'wf-1', nodeId: 'workflow-wf-1' }));
  expect(fetchCalls).toEqual([{ input: 'http://127.0.0.1:4321/workflow/instances/wf-1', init: { method: 'DELETE', body: undefined, headers: undefined } }]);
  expect(refreshCount).toBe(1);
  expect(selectedNodeValue).toBe(null);
  await act(async () => root.unmount());
});
