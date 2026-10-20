// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { useProjectStore } from '../../../shared/stores/projectStore';
import StatusBar from './StatusBar';

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
    useProjectStore.setState({ currentProject: null, activeProject: null, wells: [] });
    vi.restoreAllMocks();
});

async function renderStatusBar(): Promise<HTMLElement> {
    const host = document.createElement('div');
    const root = createRoot(host);
    document.body.appendChild(host);
    await act(async () => { root.render(<StatusBar />); });
    return host;
}

it('shows the containing folder so a project name is not ambiguous', async () => {
    useProjectStore.setState({
        currentProject: {
            project_id: 'p1',
            project_name: 'Test',
            location: '/Users/evaristo_ariza/test/ProjectsFolder/Test',
            coordinate_system: 'EPSG:4326',
            unit_system: 'ft',
        },
        wells: [],
    });
    const host = await renderStatusBar();
    expect(host.textContent).toContain('Test');
    expect(host.textContent).toContain('/Users/evaristo_ariza/test/ProjectsFolder');
    expect(host.textContent).not.toContain('/Users/evaristo_ariza/test/ProjectsFolder/Test/');
});

it('omits the folder when no project is open', async () => {
    const host = await renderStatusBar();
    expect(host.textContent).not.toContain('/Users/');
});

it('finds the containing folder for Windows-style project paths', async () => {
    useProjectStore.setState({
        currentProject: {
            project_id: 'p2',
            project_name: 'Test',
            location: 'C:\\Users\\evaristo\\ProjectsFolder\\Test',
            coordinate_system: '',
            unit_system: 'm',
        },
        wells: [],
    });
    const host = await renderStatusBar();
    expect(host.textContent).toContain('C:\\Users\\evaristo\\ProjectsFolder');
    expect(host.textContent).not.toContain('C:\\Users\\evaristo\\ProjectsFolder\\Test');
});
