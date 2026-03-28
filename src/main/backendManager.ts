import { ChildProcess, spawn } from 'child_process';
import { findOpenPort, tryUsePort, checkBackendHealth, postBackendJson } from './backendUtils';

const BACKEND_START_TIMEOUT_MS = 30000;
const BACKEND_POLL_INTERVAL_MS = 200;

/**
 * Wait for backend to be ready
 */
export const waitForBackendReady = (port: number, process: ChildProcess): Promise<void> => {
    return new Promise((resolve, reject) => {
        let settled = false;
        const deadline = Date.now() + BACKEND_START_TIMEOUT_MS;

        const finish = (callback: () => void) => {
            if (settled) return;
            settled = true;
            process.off('close', handleClose);
            process.off('error', handleError);
            callback();
        };

        const handleClose = (code: number | null) => {
            finish(() => reject(new Error(`Python backend exited before becoming ready (code ${code ?? 'unknown'})`)));
        };

        const handleError = (error: Error) => {
            finish(() => reject(error));
        };

        const poll = async () => {
            if (Date.now() >= deadline) {
                finish(() => reject(new Error(`Python backend did not become ready within ${BACKEND_START_TIMEOUT_MS}ms`)));
                return;
            }

            const healthy = await checkBackendHealth(port);
            if (healthy) {
                finish(() => resolve());
                return;
            }

            setTimeout(poll, BACKEND_POLL_INTERVAL_MS);
        };

        process.on('close', handleClose);
        process.on('error', handleError);
        void poll();
    });
};

/**
 * Restore active project context after backend restart
 */
export const restoreActiveProjectContext = async (port: number, store: any) => {
    const currentProjectPath = store.get('currentProjectPath');
    if (typeof currentProjectPath !== 'string' || currentProjectPath.length === 0) {
        return;
    }

    await postBackendJson(port, '/projects/open', {
        project_path: currentProjectPath,
    });
};

interface BackendManager {
    getPort: () => number;
    process: ChildProcess | null;
    start: (preferredPort?: number) => Promise<void>;
    restart: () => Promise<void>;
    stop: () => void;
}

/**
 * Create a backend manager instance
 */
export const createBackendManager = (
    pythonExecutable: string,
    backendPath: string,
    store: any
): BackendManager => {
    let port = 0;
    let process: ChildProcess | null = null;
    let isRestarting = false;

    const getPort = () => port;

    const start = async (preferredPort?: number) => {
        if (preferredPort) {
            try {
                port = await tryUsePort(preferredPort);
            } catch {
                port = await findOpenPort();
            }
        } else {
            port = await findOpenPort();
        }

        console.log(`Starting Python backend on port ${port} using ${pythonExecutable}...`);

        process = spawn(pythonExecutable, ['-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', port.toString()], {
            cwd: backendPath,
        });

        process.stdout?.on('data', (data) => console.log(`[Python]: ${data.toString().trim()}`));
        process.stderr?.on('data', (data) => console.error(`[Python API]: ${data.toString().trim()}`));

        process.on('close', (code) => {
            console.log(`Python process exited with code ${code}`);
            process = null;
        });

        await waitForBackendReady(port, process);
        console.log(`Python backend is ready on port ${port}`);
    };

    const restart = async () => {
        if (isRestarting) {
            return;
        }

        isRestarting = true;
        const restartPort = port;

        try {
            await start(restartPort);
            await restoreActiveProjectContext(port, store);
            console.log(`Python backend restarted on port ${port}`);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            console.error(`Failed to restart Python backend: ${message}`);
        } finally {
            isRestarting = false;
        }
    };

    const stop = () => {
        if (process) {
            process.kill();
            process = null;
        }
    };

    return {
        getPort,
        process,
        start,
        restart,
        stop,
    };
};
