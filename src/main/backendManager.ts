import { ChildProcess } from 'child_process';
import { startBackendProcess } from './backendManagerStart';
import { restartBackendProcess } from './backendManagerRestart';
import type { BackendManager, ElectronStore } from './backendManagerTypes';

export const createBackendManager = (pythonExecutable: string, backendPath: string, store: ElectronStore): BackendManager => {
    let port = 0;
    let process: ChildProcess | null = null;
    let isRestarting = false;
    let isStopping = false;
    const getPort = () => port;
    const watch = (nextProcess: ChildProcess) => {
        nextProcess.once('close', () => {
            if (process === nextProcess) process = null;
            if (isRestarting || isStopping) return;
            void restart();
        });
    };
    const start = async (preferredPort?: number) => {
        const result = await startBackendProcess(pythonExecutable, backendPath, preferredPort);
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
        if (process) { process.kill(); process = null; }
    };
    return { getPort, process, start, restart, stop };
};
