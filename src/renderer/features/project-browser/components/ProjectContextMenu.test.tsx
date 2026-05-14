// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';
import ProjectContextMenu from './ProjectContextMenu';

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => { document.body.innerHTML = ''; });

it('offers a remove action for zone rows', async () => {
  const host = document.createElement('div');
  const root = createRoot(host);
  let closeCount = 0;
  let confirm: unknown = null;
  const onClose = () => { closeCount += 1; };
  const onSetDeleteConfirm = (value: unknown) => { confirm = value; };
  await act(async () => root.render(
    <ProjectContextMenu
      contextMenu={{ x: 0, y: 0, type: 'zone', node: { id: 'zone-1', name: 'Zone A', top_md: 1000, base_md: 1100, datasetId: 'dataset-1' }, nodeId: 'zone|dataset-1|zone-1' }}
      onOpenWell={() => {}}
      onSetDeleteConfirm={onSetDeleteConfirm}
      onClose={onClose}
    />,
  ));
  const button = host.querySelector('button[title="Remove Zone"]') as HTMLButtonElement | null;
  await act(async () => button?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  expect(closeCount).toBe(1);
  expect(confirm).toEqual({ type: 'zone', name: 'Zone A', id: 'zone-1', nodeId: 'zone|dataset-1|zone-1', datasetId: 'dataset-1', topMd: 1000, baseMd: 1100 });
  await act(async () => root.unmount());
});

it('offers a delete action for saved workflows', async () => {
  const host = document.createElement('div');
  const root = createRoot(host);
  let confirm: unknown = null;
  await act(async () => root.render(
    <ProjectContextMenu
      contextMenu={{ x: 0, y: 0, type: 'workflow', node: { workflow_id: 'wf-1', name: 'Workflow A', status: 'saved' }, nodeId: 'workflow-wf-1' }}
      onOpenWell={() => {}}
      onSetDeleteConfirm={(value) => { confirm = value; }}
      onClose={() => {}}
    />,
  ));
  const button = host.querySelector('button[title="Delete Workflow"]') as HTMLButtonElement | null;
  await act(async () => button?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  expect(confirm).toEqual({ type: 'workflow', name: 'Workflow A', id: 'wf-1', nodeId: 'workflow-wf-1' });
  await act(async () => root.unmount());
});
