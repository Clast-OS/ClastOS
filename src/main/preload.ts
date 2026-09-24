import { contextBridge, ipcRenderer } from 'electron';

// Expose protected methods that allow the renderer process to use IPC
contextBridge.exposeInMainWorld('electronAPI', {
    getBackendPort: () => ipcRenderer.invoke('get-backend-port'),
    openFolder: () => ipcRenderer.invoke('dialog:openFolder'),
    openFile: (options?: { title?: string; extensions?: string[] }) => ipcRenderer.invoke('dialog:openFile', options),
    whisperGetConfig: () => ipcRenderer.invoke('whisper:get-config'),
    whisperSetConfig: (config: { executable?: string; modelPath?: string; language?: 'auto' | 'en' | 'es' }) => ipcRenderer.invoke('whisper:set-config', config),
    whisperTranscribe: (audio: ArrayBuffer) => ipcRenderer.invoke('whisper:transcribe', audio),
    storeGet: (key: string) => ipcRenderer.invoke('store:get', key),
    storeSet: (key: string, value: any) => ipcRenderer.invoke('store:set', key, value),
    storeDelete: (key: string) => ipcRenderer.invoke('store:delete', key),
    getFilePath: (file: File) => {
        const { webUtils } = require('electron');
        return webUtils.getPathForFile(file);
    },
    agentSetSecret: (profileId: string, secret: string) => ipcRenderer.invoke('agent:setSecret', profileId, secret),
    agentGetSecret: (profileId: string) => ipcRenderer.invoke('agent:getSecret', profileId),
    agentDeleteSecret: (profileId: string) => ipcRenderer.invoke('agent:deleteSecret', profileId),
    /** Subscribe to system resume events (screen unlock / OS wake). Returns unsub fn. */
    onSystemResume: (callback: () => void) => {
        ipcRenderer.on('system:resume', callback)
        return () => ipcRenderer.removeListener('system:resume', callback)
    },
    /** Subscribe to ClastOS backend events. Returns unsub fn. */
    onClastOSEvent: (callback: (type: string, payload: unknown) => void) => {
        ipcRenderer.send('clastos:event-subscribe');
        const handler = (_event: Electron.IpcRendererEvent, type: string, payload: unknown) => callback(type, payload);
        ipcRenderer.on('clastos:event', handler)
        return () => {
            ipcRenderer.removeListener('clastos:event', handler)
            ipcRenderer.send('clastos:event-unsubscribe')
        }
    },
});
