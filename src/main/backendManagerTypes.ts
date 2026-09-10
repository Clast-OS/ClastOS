import { ChildProcess } from 'child_process';

export const BACKEND_START_TIMEOUT_MS = 30000;
export const BACKEND_POLL_INTERVAL_MS = 200;
// Crash-loop guard: give up auto-restart after this many crashes inside the window.
export const MAX_CRASH_RESTARTS = 5;
export const CRASH_WINDOW_MS = 60000;
export const RESTART_BACKOFF_BASE_MS = 1000;
export const RESTART_BACKOFF_MAX_MS = 30000;

export interface ElectronStore {
    get: (key: string) => unknown;
    set: (key: string, value: unknown) => void;
    delete: (key: string) => void;
}

export interface BackendManager {
    getPort: () => number;
    process: ChildProcess | null;
    start: (preferredPort?: number) => Promise<void>;
    restart: () => Promise<void>;
    stop: () => void;
}
