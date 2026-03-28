import * as path from 'path';
import * as fs from 'fs';
import { execFileSync } from 'child_process';
import { app } from 'electron';

/**
 * Resolve the Python 3 executable to use for the backend.
 *
 * Resolution order (first found wins):
 *  1. CLASTOS_PYTHON environment variable
 *  2. .pyenv 3.11.x install in $HOME
 *  3. `python3` on PATH
 *  4. `python` on PATH
 *
 * Throws if no Python ≥ 3.9 executable is found.
 */
export const resolvePythonExecutable = (): string => {
    // 1. Explicit override (useful for packaged builds and CI)
    if (process.env.CLASTOS_PYTHON) {
        return process.env.CLASTOS_PYTHON;
    }

    // 2. pyenv — check common version directories (newest first)
    const pyenvRoot = process.env.PYENV_ROOT ?? path.join(app.getPath('home'), '.pyenv');
    const pyenvVersionsDir = path.join(pyenvRoot, 'versions');
    if (fs.existsSync(pyenvVersionsDir)) {
        const versions = fs.readdirSync(pyenvVersionsDir)
            .filter(v => /^3\.(9|10|11|12|13)/.test(v))
            .sort()
            .reverse();
        for (const v of versions) {
            const candidate = path.join(pyenvVersionsDir, v, 'bin', 'python');
            if (fs.existsSync(candidate)) {
                return candidate;
            }
        }
    }

    // 3 & 4. PATH lookup
    for (const cmd of ['python3', 'python']) {
        try {
            const result = execFileSync(cmd, ['--version'], { encoding: 'utf8', timeout: 3000 });
            const match = result.match(/Python (\d+)\.(\d+)/);
            if (match && parseInt(match[1]) >= 3 && parseInt(match[2]) >= 9) {
                return cmd;
            }
        } catch {
            // not found or wrong version — try next
        }
    }

    throw new Error(
        'Python 3.9+ not found.\n\n' +
        'Install Python 3.11 (https://python.org) or set the CLASTOS_PYTHON ' +
        'environment variable to the full path of a Python ≥ 3.9 executable.\n\n' +
        'Example: CLASTOS_PYTHON=/usr/local/bin/python3 open ClastOS.app'
    );
};
