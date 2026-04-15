import { app, BrowserWindow, ipcMain, dialog, screen } from 'electron';
import * as path from 'path';
import Store from 'electron-store';
import { createBackendManager } from './backendManager';
import { resolvePythonExecutable } from './pythonResolver';
import type { ElectronStore } from './backendManagerTypes';

// electron-store v11 requires projectName at runtime but it's missing from types
type StoreOptions = ConstructorParameters<typeof Store>[0]
const storeOptions: StoreOptions & { projectName?: string } = {
    projectName: 'clastos',
}
const store = new Store(storeOptions) as unknown as ElectronStore;

let mainWindow: BrowserWindow | null = null;
let backendManager: ReturnType<typeof createBackendManager> | null = null;

const createMainWindow = () => {
    const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    mainWindow = new BrowserWindow({
        x: workArea.x,
        y: workArea.y,
        width: workArea.width,
        height: workArea.height,
        backgroundColor: '#0F1117',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            backgroundThrottling: false,
        },
    });

    // Prevent renderer reload on display sleep / screen saver wake
    mainWindow.webContents.on('will-navigate', (event) => {
        if (!event.url.startsWith('http://localhost')) {
            event.preventDefault();
        }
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
    }
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        if (backendManager) {
            backendManager.stop();
        }
        app.quit();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
    }
});
