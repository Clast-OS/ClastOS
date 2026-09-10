import { EventEmitter } from 'events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBackendManager } from './backendManager';
import { restartBackendProcess } from './backendManagerRestart';
import { startBackendProcess } from './backendManagerStart';

vi.mock('./backendManagerStart', () => ({ startBackendProcess: vi.fn() }));
vi.mock('./backendManagerRestart', () => ({ restartBackendProcess: vi.fn() }));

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
    // Crash restarts are deferred by backoff — wait it out instead of one microtask.
    await vi.waitFor(() => expect(restartBackendProcess).toHaveBeenCalledOnce(), { timeout: 5000 });
    expect(manager.getPort()).toBe(49182);
  });

  it('gives up restarting after repeated crashes in a short window', async () => {
    vi.useFakeTimers();
    try {
      const procs: EventEmitter[] = [];
      vi.mocked(startBackendProcess).mockImplementation(async () => {
        const p = proc();
        procs.push(p);
        return { port: 49181, process: p as never };
      });
      vi.mocked(restartBackendProcess).mockImplementation(async () => {
        const p = proc();
        procs.push(p);
        return { port: 49182, process: p as never };
      });
      const manager = createBackendManager('python', 'backend', { get: vi.fn(), set: vi.fn(), delete: vi.fn() });
      await manager.start();
      // Backoffs are 1s, 2s, 4s, 8s, 16s; the 6th crash inside 60s gives up.
      for (const waitMs of [1000, 2000, 4000, 8000, 16000, 16000]) {
        procs[procs.length - 1].emit('close', 1);
        await vi.advanceTimersByTimeAsync(waitMs);
      }
      expect(restartBackendProcess).toHaveBeenCalledTimes(5);
    } finally {
      vi.useRealTimers();
    }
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
