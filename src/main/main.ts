import { app, BrowserWindow, globalShortcut, ipcMain, dialog, screen, safeStorage, powerMonitor } from 'electron';
import * as path from 'path';
import Store from 'electron-store';
import { createBackendManager } from './backendManager';
import { devBackendPath, resolvePythonExecutable } from './pythonResolver';
import type { ElectronStore } from './backendManagerTypes';
import { getWhisperConfig, setWhisperConfig, transcribeAudio } from './whisperBridge';

let eventPollTimeout: ReturnType<typeof setTimeout> | null = null;
let eventSubscriberCount = 0;

const startEventPolling = () => {
    if (eventPollTimeout || eventSubscriberCount <= 0) return;
    const schedule = (delayMs: number) => {
        if (eventSubscriberCount <= 0) return;
        eventPollTimeout = setTimeout(poll, delayMs);
    };
    const poll = async () => {
        eventPollTimeout = null;
        if (!backendManager || !mainWindow || eventSubscriberCount <= 0) return;
        if (!backendManager || !mainWindow) return;
        try {
            const port = backendManager.getPort();
            const res = await fetch(`http://127.0.0.1:${port}/events/drain`);
            if (!res.ok) {
                schedule(1000);
                return;
            }
            const events = (await res.json()) as { type: string; payload: unknown }[];
            for (const evt of events) {
                mainWindow.webContents.send('clastos:event', evt.type, evt.payload);
            }
            schedule(events.length > 0 ? 100 : 1000);
        } catch { /* backend not ready or connection dropped */ }
        if (!eventPollTimeout) schedule(1000);
    };
    schedule(1000);
};

const stopEventPolling = () => {
    if (eventPollTimeout) {
        clearTimeout(eventPollTimeout);
        eventPollTimeout = null;
    }
};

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
    ipcMain.handle('dialog:openFile', async (_event, options?: { title?: string; extensions?: string[] }) => {
        if (!mainWindow) return null;
        const result = await dialog.showOpenDialog(mainWindow, {
            title: options?.title,
            properties: ['openFile'],
            filters: options?.extensions?.length ? [{ name: 'Files', extensions: options.extensions }] : undefined,
        });
        return result.canceled ? null : result.filePaths[0];
    });
    ipcMain.handle('whisper:get-config', () => getWhisperConfig(store));
    ipcMain.handle('whisper:set-config', (_event, config: { executable?: string; modelPath?: string; language?: 'auto' | 'en' | 'es' }) => setWhisperConfig(store, config));
    ipcMain.handle('whisper:transcribe', (_event, audio: ArrayBuffer) => transcribeAudio(store, audio));

    ipcMain.handle('store:get', (_event, key) => store.get(key));
    ipcMain.handle('store:set', (_event, key, value) => store.set(key, value));
    ipcMain.handle('store:delete', (_event, key) => store.delete(key));
    ipcMain.on('clastos:event-subscribe', () => {
        eventSubscriberCount += 1;
        startEventPolling();
    });
    ipcMain.on('clastos:event-unsubscribe', () => {
        eventSubscriberCount = Math.max(0, eventSubscriberCount - 1);
        if (eventSubscriberCount === 0) stopEventPolling();
    });

    // Secrets encrypted with OS keychain via safeStorage
    ipcMain.handle('agent:setSecret', (_event, profileId: string, secret: string) => {
        if (!safeStorage.isEncryptionAvailable()) {
            store.set(`agent_secret_${profileId}`, secret);
            return;
        }
        const encrypted = safeStorage.encryptString(secret).toString('base64');
        store.set(`agent_secret_${profileId}`, encrypted);
    });
    ipcMain.handle('agent:getSecret', (_event, profileId: string) => {
        const stored = store.get(`agent_secret_${profileId}`) as string | undefined;
        if (!stored) return null;
        if (!safeStorage.isEncryptionAvailable()) return stored;
        try {
            return safeStorage.decryptString(Buffer.from(stored, 'base64'));
        } catch {
            return null;
        }
    });
    ipcMain.handle('agent:deleteSecret', (_event, profileId: string) => {
        store.delete(`agent_secret_${profileId}`);
    });

    // Depending on whether we are in dev or prod, load the correct URL
    if (!app.isPackaged && process.env.NODE_ENV !== 'production') {
        mainWindow.loadURL('http://localhost:5173');
    } else {
        mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
    }

    mainWindow.on('closed', () => {
        mainWindow = null;
    });

    // Notify renderer when the OS wakes from sleep or the screen is unlocked
    // so the agent panel can re-establish dropped SSE connections immediately.
    powerMonitor.on('resume', () => mainWindow?.webContents.send('system:resume'));
    powerMonitor.on('unlock-screen', () => mainWindow?.webContents.send('system:resume'));
};

app.whenReady().then(async () => {
    try {
        const pythonExecutable = resolvePythonExecutable();
        // backendPath is only used in dev; packaged mode uses the bundled binary directly
        const backendPath = app.isPackaged ? '' : devBackendPath();
        backendManager = createBackendManager(pythonExecutable, backendPath, store);
        await backendManager.start();
        createMainWindow();
        globalShortcut.register('CommandOrControl+Shift+I', () => {
            mainWindow?.webContents.toggleDevTools();
        });
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`Failed to start Python backend: ${message}`);
    }
});

app.on('window-all-closed', () => {
    stopEventPolling();
    if (process.platform !== 'darwin') {
        if (backendManager) {
            backendManager.stop();
        }
        app.quit();
    }
});

// will-quit fires on every platform when the app actually quits (including
// macOS Cmd+Q, where window-all-closed above intentionally does nothing).
// Without this the Python sidecar is orphaned with zero windows open.
app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    stopEventPolling();
    if (backendManager) {
        backendManager.stop();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
    }
});
