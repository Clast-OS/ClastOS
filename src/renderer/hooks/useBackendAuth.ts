import { useEffect, useState, useCallback } from 'react';
import { useAuthStore } from '../stores/authStore';
import { useAppStore } from '../shared/stores/appStore';

/**
 * Hook for backend health check and authentication
 */
export const useBackendAuth = () => {
    const [backendStatus, setBackendStatus] = useState<string>('Connecting...');
    const setUser = useAuthStore((s) => s.setUser);
    const setIsLoading = useAuthStore((s) => s.setIsLoading);
    const setError = useAuthStore((s) => s.setError);

    const checkBackendAndAuth = useCallback(async () => {
        const delay = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

        const waitForBackendHealth = async (port: number): Promise<boolean> => {
            for (let attempt = 0; attempt < 20; attempt += 1) {
                try {
                    const healthRes = await fetch(`http://127.0.0.1:${port}/health`);
                    if (healthRes.ok) {
                        const healthData = await healthRes.json() as { status?: string };
                        if (healthData.status === 'ok') {
                            return true;
                        }
                    }
                } catch {
                    // Backend is still starting up.
                }

                await delay(250);
            }

            return false;
        };

        try {
            const port = await window.electronAPI.getBackendPort();
            const isHealthy = await waitForBackendHealth(port);

            if (!isHealthy) {
                setBackendStatus('Backend unavailable');
                return;
            }

            setBackendStatus('Backend connected');
            void useAppStore.getState().refreshBackendPort();

            try {
                setIsLoading(true);
                const authRes = await fetch(`http://127.0.0.1:${port}/auth/current-user`);
                if (!authRes.ok) throw new Error('Authentication failed');
                const userData = await authRes.json();
                setUser(userData);
            } catch (authErr: unknown) {
                const message = authErr instanceof Error ? authErr.message : 'Authentication failed';
                console.error('Auth error:', authErr);
                setError(message);
            } finally {
                setIsLoading(false);
            }
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err);
            setBackendStatus(`Failed to connect: ${message}`);
        }
    }, [setUser, setIsLoading, setError]);

    useEffect(() => {
        void checkBackendAndAuth();
    }, [checkBackendAndAuth]);

    return { backendStatus };
};
