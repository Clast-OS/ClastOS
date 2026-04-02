import { useState, useRef, useEffect } from 'react';

interface Params {
    state: string;
    files: Array<{ vaultPath?: string; name: string }>;
    formationColumn: string | null;
    depthColumn: string | null;
    formationTopsWellId: string | null;
    dataStartRow: number;
    detectedDepthUnit: string | null;
    activeProject: { location?: string; unit_system?: string } | null;
    setProgress: (v: number) => void;
    addStep: (v: string) => void;
    reset: () => void;
}

export function useCommitEffect({ state, files, formationColumn, depthColumn, formationTopsWellId, dataStartRow, detectedDepthUnit, activeProject, setProgress, addStep, reset }: Params) {
    const [port, setPort] = useState<number | null>(null);
    const [isComplete, setIsComplete] = useState(false);
    const hasStartedRef = useRef(false);

    useEffect(() => {
        window.electronAPI.getBackendPort()
            .then((p) => setPort(p && p > 0 ? p : 8000))
            .catch(() => setPort(8000));
    }, []);

    useEffect(() => {
        if (!port || hasStartedRef.current || state !== 'COMMITTED') return;
        hasStartedRef.current = true;

        (async () => {
            try {
                setProgress(25);
                addStep('Initializing database commit...');
                const file = files[0];
                if (!file?.vaultPath) throw new Error('No vaulted file found. Try dropping the file again.');

                const projectUnit = activeProject?.unit_system ?? 'm';
                const payload = {
                    project_path: activeProject?.location,
                    vault_file_path: file.vaultPath,
                    filename: file.name,
                    formation_column: formationColumn || undefined,
                    depth_column: depthColumn || undefined,
                    well_id: formationTopsWellId || undefined,
                    data_start_row: dataStartRow,
                    depth_unit: detectedDepthUnit ?? projectUnit,
                    project_unit: projectUnit,
                };

                setProgress(50);
                addStep('Writing curve data...');

                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 300000);
                const response = await fetch(`http://127.0.0.1:${port}/load/commit`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                    signal: controller.signal,
                });
                clearTimeout(timeoutId);

                if (!response.ok) throw new Error((await response.text()) || 'Commit failed');
                setProgress(100);
                setIsComplete(true);
                const { useProjectStore } = await import('../../../shared/stores/projectStore');
                useProjectStore.getState().refreshProjectBrowser();
                reset();
            } catch (err: unknown) {
                const msg = err instanceof Error && err.name === 'AbortError' ? 'Request timed out' : (err instanceof Error ? err.message : 'Unknown error');
                addStep(`Failed: ${msg}`);
            }
        })();
    }, [port, state]);

    return { isComplete };
}
