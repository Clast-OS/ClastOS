import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';

/** Where the running backend advertises itself for outside-the-app clients. */
export const backendPortFilePath = () => path.join(os.homedir(), '.clastos', 'backend.port');

export interface BackendPortFile {
    port: number;
    pid: number | null;
    startedAt: string;
}

/** Publish the loopback port. Never throws: discovery must not break boot. */
export const writeBackendPortFile = async (port: number, pid: number | null): Promise<void> => {
    try {
        const file = backendPortFilePath();
        await fs.mkdir(path.dirname(file), { recursive: true });
        const payload: BackendPortFile = { port, pid, startedAt: new Date().toISOString() };
        await fs.writeFile(file, JSON.stringify(payload), 'utf8');
    } catch (error) {
        console.error(`Failed to write backend port file: ${error instanceof Error ? error.message : String(error)}`);
    }
};

/** Withdraw the advertisement. Stale files are harmless: the bridge verifies /health. */
export const removeBackendPortFile = async (): Promise<void> => {
    try {
        await fs.unlink(backendPortFilePath());
    } catch {
        // Missing file is the common case; anything else is not worth failing stop for.
    }
};
