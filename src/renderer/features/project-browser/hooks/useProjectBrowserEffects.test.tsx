// @vitest-environment jsdom
import { act, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';
import { useProjectBrowserEffects } from './useProjectBrowserEffects';

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => { document.body.innerHTML = ''; });

it('offers workflow deletion from the Delete key when a saved workflow is selected', async () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  let deleteConfirm: unknown = null;
  function Harness() {
    const ref = useRef<HTMLDivElement>(null);
    useProjectBrowserEffects({ containerRef: ref, activeProject: { project_id: 'project-1' }, wells: [], workflows: [{ workflow_id: 'wf-1', name: 'Workflow A', status: 'saved' }], expandedNodes: {}, selectedNode: 'workflow-wf-1', deleteConfirm: null, setLoading: () => {}, setExpandedNodes: () => {}, setContextMenu: () => {}, setDeleteConfirm: (value) => { deleteConfirm = value; }, refreshProjectBrowser: async () => undefined });
    useEffect(() => { ref.current?.focus(); }, []);
    return <div ref={ref} tabIndex={0}>browser</div>;
  }
  await act(async () => root.render(<Harness />));
  await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true })));
  expect(deleteConfirm).toEqual({ type: 'workflow', name: 'Workflow A', id: 'wf-1', nodeId: 'workflow-wf-1' });
  await act(async () => root.unmount());
});
