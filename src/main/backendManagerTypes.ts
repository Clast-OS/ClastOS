import { ChildProcess } from 'child_process';

export const BACKEND_START_TIMEOUT_MS = 30000;
export const BACKEND_POLL_INTERVAL_MS = 200;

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
