import { postBackendJson } from './backendUtils';
import { startBackendProcess } from './backendManagerStart';
import type { ElectronStore } from './backendManagerTypes';

export const restoreActiveProjectContext = async (port: number, store: ElectronStore) => {
    const currentProjectPath = store.get('currentProjectPath');
    if (typeof currentProjectPath !== 'string' || currentProjectPath.length === 0) return;
    await postBackendJson(port, '/projects/open', { project_path: currentProjectPath });
};

export const restartBackendProcess = async (
    pythonExecutable: string,
    backendPath: string,
    store: ElectronStore,
    currentPort: number,
    currentProcess: import('child_process').ChildProcess | null,
): Promise<{ port: number; process: import('child_process').ChildProcess | null }> => {
    if (currentProcess) currentProcess.kill();
    const result = await startBackendProcess(pythonExecutable, backendPath, currentPort);
    await restoreActiveProjectContext(result.port, store);
    console.log(`Python backend restarted on port ${result.port}`);
    return result;
};
