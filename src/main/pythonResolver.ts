import * as path from 'path';
import * as fs from 'fs';
import { execFileSync } from 'child_process';
import { app } from 'electron';

/** Absolute path to the bundled ClastOS-backend binary inside the packaged app. */
export const bundledBackendExecutable = (): string => {
    const exeName = process.platform === 'win32' ? 'ClastOS-backend.exe' : 'ClastOS-backend';
    return path.join(process.resourcesPath, 'backend', 'ClastOS-backend', exeName);
};

/** Absolute path to the backend source directory used in dev mode. */
export const devBackendPath = (): string =>
    path.join(app.getPath('home'), 'ClastOS', 'backend');

/**
 * When packaged: return the bundled binary path.
 * When dev: return the system Python executable.
 */
export const resolvePythonExecutable = (): string => {
    if (app.isPackaged) {
        const bin = bundledBackendExecutable();
        if (!fs.existsSync(bin)) {
            throw new Error(
                `Bundled backend binary not found at:\n  ${bin}\n\n` +
                'Run: ./scripts/build-backend.sh  before packaging.'
            );
        }
        return bin;
    }
    return resolveSystemPython();
};

/**
 * Resolve a Python 3.9+ executable from the system for dev mode.
 *
 * Resolution order:
 *  1. CLASTOS_PYTHON env var
 *  2. .pyenv 3.11.x install in $HOME
 *  3. python3 / python on PATH
 */
const resolveSystemPython = (): string => {
    if (process.env.CLASTOS_PYTHON) {
        return process.env.CLASTOS_PYTHON;
    }

    const pyenvRoot = process.env.PYENV_ROOT ?? path.join(app.getPath('home'), '.pyenv');
    const pyenvVersionsDir = path.join(pyenvRoot, 'versions');
    if (fs.existsSync(pyenvVersionsDir)) {
        const versions = fs.readdirSync(pyenvVersionsDir)
            .filter(v => /^3\.(9|10|11|12|13)/.test(v))
            .sort()
            .reverse();
        for (const v of versions) {
            const candidate = path.join(pyenvVersionsDir, v, 'bin', 'python');
            if (fs.existsSync(candidate)) return candidate;
        }
    }

    for (const cmd of ['python3', 'python']) {
        try {
            const result = execFileSync(cmd, ['--version'], { encoding: 'utf8', timeout: 3000 });
            const match = result.match(/Python (\d+)\.(\d+)/);
            if (match && parseInt(match[1]) >= 3 && parseInt(match[2]) >= 9) return cmd;
        } catch {
            // not found or wrong version
        }
    }

    throw new Error(
        'Python 3.9+ not found.\n\n' +
        'Install Python 3.11 (https://python.org) or set the CLASTOS_PYTHON ' +
        'environment variable to the full path of a Python ≥ 3.9 executable.'
    );
};
