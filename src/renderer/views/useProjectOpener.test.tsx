// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useProjectStore } from '../shared/stores/projectStore';
import { useProjectOpener } from './useProjectOpener';

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const originalFetch = globalThis.fetch;

interface OpenCall {
    path: string;
    force_open: boolean;
}

let openCalls: OpenCall[] = [];

function mockWindow(options: {
    confirm?: (message: string) => boolean;
    alert?: (message: string) => void;
}): void {
    Object.defineProperty(globalThis, 'electronAPI', {
        value: {
            getBackendPort: async () => 57821,
            storeSet: async () => undefined,
            storeGet: async () => [],
        },
        configurable: true,
        writable: true,
    });
    Object.defineProperty(globalThis, 'confirm', {
        value: options.confirm ?? (() => false),
        configurable: true,
        writable: true,
    });
    Object.defineProperty(globalThis, 'alert', {
        value: options.alert ?? (() => undefined),
        configurable: true,
        writable: true,
    });
}

function mockOpenResponses(responses: Array<{ status: number; body: unknown }>): void {
    let index = 0;
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as { project_path: string; force_open: boolean };
        openCalls.push({ path: body.project_path, force_open: body.force_open });
        const response = responses[Math.min(index, responses.length - 1)];
        index += 1;
        return new Response(JSON.stringify(response.body), { status: response.status });
    }) as typeof fetch;
}

async function openProject(path: string): Promise<void> {
    const host = document.createElement('div');
    const root = createRoot(host);
    document.body.appendChild(host);
    function Test() {
        const opener = useProjectOpener(() => undefined);
        return <button onClick={() => void opener.handleOpenProject(path)}>open</button>;
    }
    await act(async () => { root.render(<Test />); });
    await act(async () => {
        host.querySelector('button')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => root.unmount());
}

beforeEach(() => {
    openCalls = [];
    useProjectStore.setState({ activeProject: null, currentProject: null, isProjectOpen: false });
    vi.spyOn(useProjectStore.getState(), 'refreshProjectBrowser').mockResolvedValue(undefined);
});

afterEach(() => {
    for (const key of ['electronAPI', 'confirm', 'alert']) {
        Reflect.deleteProperty(globalThis, key);
    }
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
});

it('opens a project and marks it active', async () => {
    mockWindow({});
    mockOpenResponses([{
        status: 200,
        body: { status: 'success', project: { project_id: 'p1', name: 'Test', coordinate_system: 'EPSG:4326', unit_system: 'ft' } },
    }]);
    await openProject('/projects/Test');
    expect(openCalls).toEqual([{ path: '/projects/Test', force_open: false }]);
    expect(useProjectStore.getState().activeProject?.project_name).toBe('Test');
});

it('offers to force-close the other session when the project is locked', async () => {
    const confirmSpy = vi.fn((_message: string) => true);
    mockWindow({ confirm: confirmSpy });
    mockOpenResponses([
        { status: 409, body: { detail: 'This project is already open in another ClastOS session (process 123). Close that session and try again.' } },
        { status: 200, body: { status: 'success', project: { project_id: 'p1', name: 'Test', coordinate_system: 'EPSG:4326', unit_system: 'ft' } } },
    ]);
    await openProject('/projects/Test');
    expect(confirmSpy).toHaveBeenCalledOnce();
    const message = String(confirmSpy.mock.calls[0][0]);
    expect(message).toContain('already open in another ClastOS session');
    expect(message).not.toContain('remove the WAL');
    expect(openCalls[1]).toEqual({ path: '/projects/Test', force_open: true });
});

it('does not force-open a locked project when the user declines', async () => {
    const confirmSpy = vi.fn((_message: string) => false);
    const alertSpy = vi.fn();
    mockWindow({ confirm: confirmSpy, alert: alertSpy });
    mockOpenResponses([{
        status: 409,
        body: { detail: 'This project is already open in another ClastOS session (process 123). Close that session and try again.' },
    }]);
    await openProject('/projects/Test');
    expect(confirmSpy).toHaveBeenCalledOnce();
    expect(openCalls).toHaveLength(1);
    expect(alertSpy).not.toHaveBeenCalled();
});

it('offers to recover a project that did not close cleanly', async () => {
    const confirmSpy = vi.fn((_message: string) => true);
    mockWindow({ confirm: confirmSpy });
    mockOpenResponses([
        { status: 500, body: { detail: 'This project did not close cleanly: its write-ahead log (WAL) could not be replayed. Recover the project to continue from its last checkpoint.' } },
        { status: 200, body: { status: 'success', project: { project_id: 'p1', name: 'Test', coordinate_system: 'EPSG:4326', unit_system: 'ft' } } },
    ]);
    await openProject('/projects/Test');
    expect(confirmSpy).toHaveBeenCalledOnce();
    expect(String(confirmSpy.mock.calls[0][0])).toContain('did not close cleanly');
    expect(openCalls[1]).toEqual({ path: '/projects/Test', force_open: true });
});

it('reports an unexpected failure without offering recovery', async () => {
    const confirmSpy = vi.fn((_message: string) => true);
    const alertSpy = vi.fn();
    mockWindow({ confirm: confirmSpy, alert: alertSpy });
    mockOpenResponses([{ status: 500, body: { detail: 'Internal server error' } }]);
    await openProject('/projects/Test');
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(alertSpy).toHaveBeenCalledWith('Failed to open project: Internal server error');
    expect(openCalls).toHaveLength(1);
});
