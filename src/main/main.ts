import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import * as path from 'path';
import Store from 'electron-store';
import { findOpenPort, tryUsePort, checkBackendHealth, postBackendJson } from './backendUtils';
import { createBackendManager, restoreActiveProjectContext } from './backendManager';
import { resolvePythonExecutable } from './pythonResolver';

const store = new Store();

let mainWindow: BrowserWindow | null = null;
let backendManager: ReturnType<typeof createBackendManager> | null = null;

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

    ipcMain.handle('get-backend-port', () => backendManager?.getPort() ?? 0);
    ipcMain.handle('dialog:openFolder', async () => {
        if (!mainWindow) return null;
        const result = await dialog.showOpenDialog(mainWindow, {
            properties: ['openDirectory', 'createDirectory'],
        });
        if (result.canceled) return null;
        return result.filePaths[0];
    });

    ipcMain.handle('store:get', (_event, key) => store.get(key));
    ipcMain.handle('store:set', (_event, key, value) => store.set(key, value));
    ipcMain.handle('store:delete', (_event, key) => store.delete(key));

    // Depending on whether we are in dev or prod, load the correct URL
    if (!app.isPackaged && process.env.NODE_ENV !== 'production') {
        mainWindow.loadURL('http://localhost:5173');
    } else {
        mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
    }

    mainWindow.on('closed', () => {
        mainWindow = null;
    });
};

app.whenReady().then(async () => {
    try {
        const pythonExecutable = resolvePythonExecutable();
        const backendPath = path.join(app.getPath('home'), 'ClastOS/backend');

        backendManager = createBackendManager(pythonExecutable, backendPath, store);
        await backendManager.start();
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
    backendManager?.stop();
    if (process.platform !== 'darwin') {
        app.quit();
    }
});
