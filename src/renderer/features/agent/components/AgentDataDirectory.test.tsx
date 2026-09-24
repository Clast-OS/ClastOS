// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { AgentDataDirectory } from './AgentDataDirectory';
import { useAppStore } from '../../../shared/stores/appStore';

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const openFolder = vi.fn(async () => '/data/picked');

Object.defineProperty(window, 'electronAPI', {
  value: { openFolder },
  configurable: true,
});

afterEach(() => {
  document.body.innerHTML = '';
  vi.clearAllMocks();
  useAppStore.setState({ dataDirectory: null });
});

async function renderRow() {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => { root.render(<AgentDataDirectory />); });
  return { host, root };
}

it('shows not-set state and stores the picked folder on Browse', async () => {
  const { host, root } = await renderRow();
  expect(host.textContent).toContain('Data folder: not set');
  const browse = Array.from(host.querySelectorAll('button')).find((el) => el.textContent === 'Browse');
  await act(async () => { browse?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(openFolder).toHaveBeenCalledTimes(1);
  expect(useAppStore.getState().dataDirectory).toBe('/data/picked');
  expect(host.textContent).toContain('/data/picked');
  await act(async () => root.unmount());
});

it('clears the folder with the X button', async () => {
  useAppStore.setState({ dataDirectory: '/data/logs' });
  const { host, root } = await renderRow();
  const clear = host.querySelector('button[title="Clear data folder"]');
  await act(async () => { clear?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(useAppStore.getState().dataDirectory).toBeNull();
  expect(host.textContent).toContain('Data folder: not set');
  await act(async () => root.unmount());
});
