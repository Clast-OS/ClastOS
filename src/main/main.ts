import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import * as path from 'path';
import { spawn, ChildProcess } from 'child_process';
import * as http from 'http';
import * as net from 'net';
import Store from 'electron-store';

const store = new Store();

let mainWindow: BrowserWindow | null = null;
let pythonProcess: ChildProcess | null = null;
let backendPort = 0;
let isAppQuitting = false;
let isRestartingBackend = false;
const BACKEND_START_TIMEOUT_MS = 30000;
const BACKEND_POLL_INTERVAL_MS = 200;

// Function to find an open port dynamically
const findOpenPort = (): Promise<number> => {
    return new Promise((resolve, reject) => {
        const server = net.createServer();
        server.listen(0, '127.0.0.1', () => {
            const port = (server.address() as net.AddressInfo).port;
            server.close(() => resolve(port));
        });
        server.on('error', reject);
    });
};

const tryUsePort = (port: number): Promise<number> => {
    return new Promise((resolve, reject) => {
        const server = net.createServer();
        server.once('error', reject);
        server.listen(port, '127.0.0.1', () => {
            const boundPort = (server.address() as net.AddressInfo).port;
            server.close((closeError) => {
                if (closeError) {
                    reject(closeError);
                    return;
                }
                resolve(boundPort);
            });
        });
    });
};

const checkBackendHealth = (port: number): Promise<boolean> => {
    return new Promise((resolve) => {
        const req = http.get(
            {
                host: '127.0.0.1',
                port,
                path: '/health',
                timeout: 1000,
            },
            (res) => {
                if (res.statusCode !== 200) {
                    res.resume();
                    resolve(false);
                    return;
                }

                let body = '';
                res.setEncoding('utf8');
                res.on('data', (chunk: string) => {
                    body += chunk;
                });
                res.on('end', () => {
                    try {
                        const payload = JSON.parse(body) as { status?: string };
                        resolve(payload.status === 'ok');
                    } catch {
                        resolve(false);
                    }
                });
            }
        );

        req.on('error', () => resolve(false));
        req.on('timeout', () => {
            req.destroy();
            resolve(false);
        });
    });
};

const postBackendJson = (port: number, path: string, payload: Record<string, unknown>): Promise<void> => {
    return new Promise((resolve, reject) => {
        const body = JSON.stringify(payload);
        const req = http.request(
            {
                host: '127.0.0.1',
                port,
                path,
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(body),
                },
                timeout: 5000,
            },
            (res) => {
                let responseBody = '';
                res.setEncoding('utf8');
                res.on('data', (chunk: string) => {
                    responseBody += chunk;
                });
                res.on('end', () => {
                    if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
                        resolve();
                        return;
                    }

                    reject(new Error(responseBody || `Request failed with ${res.statusCode ?? 'unknown'}`));
                });
            },
        );

        req.on('error', reject);
        req.on('timeout', () => {
            req.destroy();
            reject(new Error('Request timed out'));
        });
        req.write(body);
        req.end();
    });
};

const restoreActiveProjectContext = async (port: number) => {
    const currentProjectPath = (store as any).get('currentProjectPath');
    if (typeof currentProjectPath !== 'string' || currentProjectPath.length === 0) {
        return;
    }

    await postBackendJson(port, '/projects/open', {
        project_path: currentProjectPath,
    });
};

const waitForBackendReady = (port: number, process: ChildProcess): Promise<void> => {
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

const startPythonBackend = async (preferredPort?: number) => {
    if (preferredPort) {
        try {
            backendPort = await tryUsePort(preferredPort);
        } catch {
            backendPort = await findOpenPort();
        }
    } else {
        backendPort = await findOpenPort();
    }
    console.log(`Starting Python backend on port ${backendPort}...`);

    // Path to the pyenv python executable compiled precisely in step TASK-002
    const pythonExecutable = path.resolve(app.getPath('home'), '.pyenv/versions/3.11.9/bin/python');

    // Script argument configuration relative to project root
    const backendPath = path.join(app.getAppPath(), 'backend');

    pythonProcess = spawn(pythonExecutable, ['-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', backendPort.toString()], {
        cwd: backendPath,
    });

    pythonProcess.stdout?.on('data', (data) => console.log(`[Python]: ${data.toString().trim()}`));
    pythonProcess.stderr?.on('data', (data) => console.error(`[Python API]: ${data.toString().trim()}`));

    pythonProcess.on('close', (code) => {
        console.log(`Python process exited with code ${code}`);
        pythonProcess = null;
        if (!isAppQuitting) {
            void restartPythonBackend();
        }
    });

    await waitForBackendReady(backendPort, pythonProcess);
    console.log(`Python backend is ready on port ${backendPort}`);
};

const restartPythonBackend = async () => {
    if (isRestartingBackend) {
        return;
    }

    isRestartingBackend = true;
    const restartPort = backendPort;

    try {
        await startPythonBackend(restartPort);
        await restoreActiveProjectContext(backendPort);
        console.log(`Python backend restarted on port ${backendPort}`);
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`Failed to restart Python backend: ${message}`);
    } finally {
        isRestartingBackend = false;
    }
};

const createMainWindow = () => {
    mainWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        backgroundColor: '#0F1117',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
        },
    });

    ipcMain.handle('get-backend-port', () => backendPort);
    ipcMain.handle('dialog:openFolder', async () => {
        if (!mainWindow) return null;
        const result = await dialog.showOpenDialog(mainWindow, {
            properties: ['openDirectory', 'createDirectory'],
        });
        if (result.canceled) return null;
        return result.filePaths[0];
    });

    ipcMain.handle('store:get', (_event, key) => {
        return (store as any).get(key);
    });

    ipcMain.handle('store:set', (_event, key, value) => {
        (store as any).set(key, value);
    });

    ipcMain.handle('store:delete', (_event, key) => {
        (store as any).delete(key);
    });

    // Depending on whether we are in dev or prod, load the correct URL
    if (!app.isPackaged && process.env.NODE_ENV !== 'production') {
        // Vite dev server URL
        mainWindow.loadURL('http://localhost:5173');
    } else {
        // Build output
        mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
    }

    mainWindow.on('closed', () => {
        mainWindow = null;
    });
};

app.whenReady().then(async () => {
    try {
        await startPythonBackend();
        createMainWindow();
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`Failed to start Python backend: ${message}`);
        dialog.showErrorBox('Backend Startup Failed', `ClastOS could not start the Python backend.\n\n${message}`);
        app.quit();
        return;
    }

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createMainWindow();
        }
    });
});

app.on('window-all-closed', () => {
    isAppQuitting = true;
    if (pythonProcess) {
        pythonProcess.kill();
    }
    if (process.platform !== 'darwin') {
        app.quit();
    }
});
