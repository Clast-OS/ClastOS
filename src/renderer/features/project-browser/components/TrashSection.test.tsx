// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { BackendRequestError } from '../../../lib/backendClient';
import TrashSection from './TrashSection';

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mocks = vi.hoisted(() => ({
    getTrashItems: vi.fn(async () => [{ id: 'w1', type: 'well', name: 'Old', parent: null }]),
    restoreTrashItem: vi.fn(async () => undefined),
    emptyTrash: vi.fn(),
}));

vi.mock('../trashApi', () => ({
    getTrashItems: mocks.getTrashItems,
    restoreTrashItem: mocks.restoreTrashItem,
    emptyTrash: mocks.emptyTrash,
}));

afterEach(() => { document.body.innerHTML = ''; vi.clearAllMocks(); });

const mountAndEmptyTrash = async () => {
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
    return { host, restoredCount: () => restored, unmount: async () => { await act(async () => root.unmount()); } };
};

it('shows purge counts and reloads after empty trash succeeds', async () => {
    mocks.emptyTrash.mockResolvedValueOnce({ wells: 1, datasets: 2, curves: 3, data_rows: 100 });
    const { host, restoredCount, unmount } = await mountAndEmptyTrash();
    expect(host.textContent).toContain('Purged 1 wells, 2 datasets, 3 curves');
    expect(host.textContent).not.toContain('retained');
    expect(restoredCount()).toBe(1);
    await unmount();
});

it('lists every retained category when lineage keeps items in trash', async () => {
    mocks.emptyTrash.mockResolvedValueOnce({
        wells: 0, datasets: 0, curves: 0, data_rows: 0,
        retained: { wells: 1, datasets: 2, curves: 3 },
    });
    const { host, restoredCount, unmount } = await mountAndEmptyTrash();
    expect(host.textContent).toContain('retained (still referenced by active curves): 1 well(s), 2 dataset(s), 3 curve(s)');
    expect(restoredCount()).toBe(1);
    await unmount();
});

it('shows the backend plain-English message when empty trash is blocked', async () => {
    mocks.emptyTrash.mockRejectedValueOnce(new BackendRequestError(
        'Empty Trash could not finish: some trashed items are still referenced by other project data.',
        409,
    ));
    const { host, restoredCount, unmount } = await mountAndEmptyTrash();
    expect(host.textContent).toContain('could not finish: some trashed items are still referenced');
    expect(restoredCount()).toBe(0);
    await unmount();
});
