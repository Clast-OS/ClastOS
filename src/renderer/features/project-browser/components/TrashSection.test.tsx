// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import TrashSection from './TrashSection';

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../trashApi', () => ({
  getTrashItems: async () => [{ id: 'w1', type: 'well', name: 'Old', parent: null }],
  restoreTrashItem: async () => undefined,
  emptyTrash: async () => ({ wells: 1, datasets: 2, curves: 3, data_rows: 100 }),
}));

afterEach(() => { document.body.innerHTML = ''; });

it('shows purge counts and reloads after empty trash succeeds', async () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  let restored = 0;
  await act(async () => {
    root.render(<TrashSection activeProjectId="p1" refreshToken={0} onRestored={() => { restored += 1; }} />);
  });
  const buttons = Array.from(host.querySelectorAll('button'));
  await act(async () => { buttons[0].dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  const emptyButton = Array.from(host.querySelectorAll('button')).find((el) => el.textContent === 'Empty Trash');
  await act(async () => { emptyButton?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(host.textContent).toContain('Purged 1 wells, 2 datasets, 3 curves');
  expect(restored).toBe(1);
  await act(async () => root.unmount());
});
