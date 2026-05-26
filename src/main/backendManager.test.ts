import { EventEmitter } from 'events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBackendManager } from './backendManager';

vi.mock('./backendManagerStart', () => ({ startBackendProcess: vi.fn() }));
vi.mock('./backendManagerRestart', () => ({ restartBackendProcess: vi.fn() }));

const { startBackendProcess } = await import('./backendManagerStart');
const { restartBackendProcess } = await import('./backendManagerRestart');

const proc = () => Object.assign(new EventEmitter(), { kill: vi.fn() });

afterEach(() => vi.clearAllMocks());

describe('createBackendManager', () => {
  it('restarts the backend after an unexpected close', async () => {
    const first = proc();
    const second = proc();
    vi.mocked(startBackendProcess).mockResolvedValueOnce({ port: 49181, process: first as never });
    vi.mocked(restartBackendProcess).mockResolvedValueOnce({ port: 49182, process: second as never });
    const manager = createBackendManager('python', 'backend', { get: vi.fn(), set: vi.fn(), delete: vi.fn() });
    await manager.start();
    first.emit('close', 1);
    await Promise.resolve();
    expect(restartBackendProcess).toHaveBeenCalledOnce();
    expect(manager.getPort()).toBe(49182);
  });

  it('does not restart after an intentional stop', async () => {
    const first = proc();
    vi.mocked(startBackendProcess).mockResolvedValueOnce({ port: 49181, process: first as never });
    const manager = createBackendManager('python', 'backend', { get: vi.fn(), set: vi.fn(), delete: vi.fn() });
    await manager.start();
    manager.stop();
    first.emit('close', 0);
    await Promise.resolve();
    expect(restartBackendProcess).not.toHaveBeenCalled();
  });
});
