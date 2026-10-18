import { useCallback } from 'react';
import { useLoadingStore } from '../features/loading/store/loadingStore';
import { setPendingCapillaryUpload } from '../features/capillary-pressure/uploadBridge';

function isCapillaryText(text: string): boolean {
  const hay = text.toLowerCase();
  const keywords = ['rpm', 'produced vol', 'mercury', 'intrusion', 'porous plate', 'pore throat', 'capillary', 'pc (psi)', 'sw (fraction)', 'centrifuge', 'entry pressure', 'pc corrected', 'snw (fraction)'];
  let score = 0;
  for (const k of keywords) if (hay.includes(k)) score++;
  return score >= 2;
}

function textToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

interface Project {
    project_id: string;
    project_name: string;
    location: string;
    coordinate_system: string;
    unit_system: 'ft' | 'm';
}

export function useFileDropHandlers(currentProject: Project | null) {
    const setFiles = useLoadingStore((s) => s.setFiles);
    const updateFile = useLoadingStore((s) => s.updateFile);
    const setState = useLoadingStore((s) => s.setState);
    const reset = useLoadingStore((s) => s.reset);

    const handleDrop = useCallback(async (e: React.DragEvent) => {
        e.preventDefault();
        if (!currentProject || !e.dataTransfer.types.includes('Files')) return;
        const droppedFiles = Array.from(e.dataTransfer.files);
        if (droppedFiles.length === 0) return;
        // Smart routing: capillary pressure files go to the Capillary Pressure tool
        const capFile = droppedFiles.find((f) => /\.(csv|txt|rpt)$/i.test(f.name));
        if (capFile) {
            const text = await capFile.text();
            if (isCapillaryText(text)) {
                const nonce = Math.random().toString(36).slice(2);
                setPendingCapillaryUpload({ name: capFile.name, contentB64: textToBase64(text), nonce });
                try {
                    const { useWorkspaceStore } = await import('../stores/workspaceStore');
                    useWorkspaceStore.getState().openPlotInWorkspace('capillary_pressure', { config: { pendingNonce: nonce } });
                } catch {
                    // ignore
                }
                return;
            }
        }
        reset();
        setState('RECEIVED');
        const initialFiles = await Promise.all(droppedFiles.map(async (f) => {
            let rawContent: string | undefined;
            if (f.name.toLowerCase().endsWith('.csv')) rawContent = await f.text();
            return { id: Math.random().toString(36).substring(7), name: f.name, size: f.size, status: 'reading' as const, rawContent };
        }));
        setFiles(initialFiles);
        const port = await window.electronAPI.getBackendPort();
        for (const file of droppedFiles) {
            const fileId = initialFiles[droppedFiles.indexOf(file)].id;
            try {
                const filePath = await window.electronAPI.getFilePath(file);
                const vaultRes = await fetch(`http://127.0.0.1:${port}/vault/store`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project_path: currentProject.location, source_file_path: filePath, well_id: null }) });
                if (!vaultRes.ok) throw new Error('Vault storage failed');
                const vaultData = await vaultRes.json();
                updateFile(fileId, { status: 'reading', vaultPath: vaultData.file_path });
            } catch (err: unknown) { updateFile(fileId, { status: 'failed', error: err instanceof Error ? err.message : String(err) }); }
        }
        setState('CONFIRMED');
    }, [currentProject, reset, setState, setFiles, updateFile]);

    return { handleDrop };
}
