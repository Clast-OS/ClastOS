// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ZoneCreationSection from './ZoneCreationSection';
import type { Track } from './models';
import { useCanvasStore } from '../../stores/canvasStore';

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
    document.body.innerHTML = '';
    useCanvasStore.setState({
        zoneCreationTrackId: null,
        zoneCreationExitPromptTrackId: null,
        finalizeZoneCreation: async () => {},
    });
});

describe('ZoneCreationSection', () => {
    const track: Track = { trackId: 'track-1', width: 120, curves: [], trackType: 'zones' };

    it('shows the three exit options only after the exit prompt is armed', async () => {
        const host = document.createElement('div');
        const root = createRoot(host);
        document.body.appendChild(host);
        useCanvasStore.setState({
            zoneCreationTrackId: 'track-1',
            zoneCreationExitPromptTrackId: null,
            finalizeZoneCreation: async () => {},
        });
        await act(async () => {
            root.render(<ZoneCreationSection track={track} />);
        });
        expect(host.textContent).toContain('Press Esc');
        expect(host.textContent?.includes('Fill Gaps')).toBe(false);
        await act(async () => {
            useCanvasStore.setState({ zoneCreationExitPromptTrackId: 'track-1' });
        });
        expect(host.textContent).toContain('Fill Gaps');
        expect(host.textContent).toContain('Keep Gaps');
        expect(host.textContent).toContain('Cancel');
        await act(async () => root.unmount());
    });

    it('dismisses the prompt when cancel is clicked', async () => {
        const host = document.createElement('div');
        const root = createRoot(host);
        document.body.appendChild(host);
        useCanvasStore.setState({
            zoneCreationTrackId: 'track-1',
            zoneCreationExitPromptTrackId: 'track-1',
            finalizeZoneCreation: vi.fn(async () => {}),
        });
        await act(async () => {
            root.render(<ZoneCreationSection track={track} />);
        });
        const cancel = Array.from(host.querySelectorAll('button')).find((button) => button.textContent === 'Cancel');
        await act(async () => {
            cancel?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        });
        expect(useCanvasStore.getState().zoneCreationExitPromptTrackId).toBe(null);
        expect(host.textContent).toContain('Press Esc');
        await act(async () => root.unmount());
    });
});
