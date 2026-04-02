import { ChildProcess, spawn } from 'child_process';
import { findOpenPort, tryUsePort } from './backendUtils';
import { waitForBackendReady } from './backendManagerLifecycle';

export const startBackendProcess = async (
    pythonExecutable: string,
    backendPath: string,
    preferredPort?: number,
): Promise<{ port: number; process: ChildProcess }> => {
    let port: number;
    if (preferredPort) {
        try { port = await tryUsePort(preferredPort); } catch { port = await findOpenPort(); }
    } else { port = await findOpenPort(); }
    console.log(`Starting Python backend on port ${port} using ${pythonExecutable}...`);
    const process = spawn(pythonExecutable, ['-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', port.toString()], { cwd: backendPath });
    process.stdout?.on('data', (data) => console.log(`[Python]: ${data.toString().trim()}`));
    process.stderr?.on('data', (data) => console.error(`[Python API]: ${data.toString().trim()}`));
    process.on('close', (code) => { console.log(`Python process exited with code ${code}`); });
    await waitForBackendReady(port, process);
    console.log(`Python backend is ready on port ${port}`);
    return { port, process };
};
