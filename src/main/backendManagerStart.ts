import { ChildProcess, spawn } from 'child_process';
import { app } from 'electron';
import { findOpenPort, tryUsePort } from './backendUtils';
import { waitForBackendReady } from './backendManagerLifecycle';
import { devBackendPath } from './pythonResolver';

export const startBackendProcess = async (
    pythonExecutable: string,
    _backendPath: string,
    preferredPort?: number,
): Promise<{ port: number; process: ChildProcess }> => {
    let port: number;
    if (preferredPort) {
        try { port = await tryUsePort(preferredPort); } catch { port = await findOpenPort(); }
    } else { port = await findOpenPort(); }

    let proc: ChildProcess;

    if (app.isPackaged) {
        // Packaged: pythonExecutable IS the compiled backend binary.
        // It accepts --host and --port directly.
        console.log(`Starting bundled backend on port ${port}…`);
        proc = spawn(pythonExecutable, ['--host', '127.0.0.1', '--port', port.toString()]);
    } else {
        // Dev: pythonExecutable is a Python interpreter; run uvicorn as a module.
        const backendDir = devBackendPath();
        console.log(`Starting Python backend on port ${port} using ${pythonExecutable}…`);
        proc = spawn(
            pythonExecutable,
            ['-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', port.toString(), '--reload'],
            { cwd: backendDir },
        );
    }

    proc.stdout?.on('data', (data) => console.log(`[Python]: ${String(data).trim()}`));
    proc.stderr?.on('data', (data) => console.error(`[Python API]: ${String(data).trim()}`));
    proc.on('close', (code) => console.log(`Python process exited with code ${code}`));

    await waitForBackendReady(port, proc);
    console.log(`Python backend is ready on port ${port}`);
    return { port, process: proc };
};
