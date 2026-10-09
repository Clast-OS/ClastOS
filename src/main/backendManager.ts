import { ChildProcess } from 'child_process';
import { startBackendProcess } from './backendManagerStart';
import { restartBackendProcess } from './backendManagerRestart';
import { preferredBackendPort } from './backendUtils';
import type { BackendManager, ElectronStore } from './backendManagerTypes';
import { removeBackendPortFile } from './backendPortFile';
import { CRASH_WINDOW_MS, MAX_CRASH_RESTARTS, RESTART_BACKOFF_BASE_MS, RESTART_BACKOFF_MAX_MS } from './backendManagerTypes';

export const createBackendManager = (pythonExecutable: string, backendPath: string, store: ElectronStore): BackendManager => {
    let port = 0;
    let process: ChildProcess | null = null;
    let isRestarting = false;
    let isStopping = false;
    let crashTimestamps: number[] = [];
    let restartTimer: ReturnType<typeof setTimeout> | null = null;
    const getPort = () => port;
    const clearRestartTimer = () => {
        if (restartTimer) { clearTimeout(restartTimer); restartTimer = null; }
    };
    // Returns the backoff delay, or null when the crash budget is exhausted.
    const recordCrash = (): number | null => {
        const now = Date.now();
        crashTimestamps = [...crashTimestamps.filter((t) => now - t < CRASH_WINDOW_MS), now];
        if (crashTimestamps.length > MAX_CRASH_RESTARTS) return null;
        return Math.min(RESTART_BACKOFF_BASE_MS * 2 ** (crashTimestamps.length - 1), RESTART_BACKOFF_MAX_MS);
    };
    const watch = (nextProcess: ChildProcess) => {
        nextProcess.once('close', () => {
            if (process === nextProcess) process = null;
            if (isRestarting || isStopping) return;
            const delayMs = recordCrash();
            if (delayMs === null) {
                console.error(`Python backend crashed ${MAX_CRASH_RESTARTS} times within ${CRASH_WINDOW_MS / 1000}s; giving up automatic restart.`);
                return;
            }
            clearRestartTimer();
            restartTimer = setTimeout(() => { restartTimer = null; void restart(); }, delayMs);
        });
    };
    const start = async (preferredPort?: number) => {
        clearRestartTimer();
        crashTimestamps = [];
        // CLASTOS_PORT pins the backend for static-URL clients; explicit
        // callers (restarts keep the current port) win over the environment.
        const result = await startBackendProcess(pythonExecutable, backendPath, preferredPort ?? preferredBackendPort());
        port = result.port; process = result.process;
        isStopping = false;
        watch(result.process);
    };
    const restart = async () => {
        if (isRestarting) return;
        isRestarting = true;
        try {
            const result = await restartBackendProcess(pythonExecutable, backendPath, store, port, process);
            port = result.port; process = result.process;
            isStopping = false;
            if (result.process) watch(result.process);
        } catch (error) {
            console.error(`Failed to restart Python backend: ${error instanceof Error ? error.message : String(error)}`);
        } finally { isRestarting = false; }
    };
    const stop = () => {
        isStopping = true;
        clearRestartTimer();
        if (process) { process.kill(); process = null; }
        void removeBackendPortFile();
    };
    return { getPort, process, start, restart, stop };
};
