/// <reference types="vite/client" />

/**
 * Global type declarations for ClastOS renderer process
 */

export {};

declare global {
    interface Window {
        electronAPI: {
            getBackendPort: () => Promise<number>;
            openFolder: () => Promise<string | null>;
            storeGet: (key: string) => Promise<any>;
            storeSet: (key: string, value: any) => Promise<void>;
            storeDelete: (key: string) => Promise<void>;
            getFilePath: (file: File) => Promise<string>;
            agentSetSecret: (profileId: string, secret: string) => Promise<void>;
            agentGetSecret: (profileId: string) => Promise<string | null>;
            agentDeleteSecret: (profileId: string) => Promise<void>;
            /** Subscribe to OS resume / screen-unlock events. Returns an unsubscribe fn. */
            onSystemResume: (callback: () => void) => () => void;
            /** Subscribe to ClastOS backend events. Returns an unsubscribe fn. */
            onClastOSEvent: (callback: (type: string, payload: unknown) => void) => () => void;
        };
    }
}
