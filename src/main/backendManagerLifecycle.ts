import { ChildProcess } from 'child_process';
import { checkBackendHealth } from './backendUtils';
import { BACKEND_START_TIMEOUT_MS, BACKEND_POLL_INTERVAL_MS } from './backendManagerTypes';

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
            if (healthy) { finish(() => resolve()); return; }
            setTimeout(poll, BACKEND_POLL_INTERVAL_MS);
        };
        process.on('close', handleClose);
        process.on('error', handleError);
        void poll();
    });
};
