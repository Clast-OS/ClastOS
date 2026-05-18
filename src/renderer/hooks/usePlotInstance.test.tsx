import { renderHook, waitFor } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { usePlotInstance } from './usePlotInstance';
import { usePlotInstanceStore } from '../stores/plotInstanceStore';

describe('usePlotInstance', () => {
    afterEach(() => {
        usePlotInstanceStore.setState({ hasHydrated: true, instances: {} });
    });

    it('does not initialize plot instances during render', () => {
        usePlotInstanceStore.setState({ hasHydrated: true, instances: {} });

        const Probe = () => {
            usePlotInstance({ documentId: 'doc-1', config: {}, onConfigChange: () => {} }, 'well_canvas');
            return null;
        };

        renderToString(<Probe />);

        expect(usePlotInstanceStore.getState().instances).toEqual({});
    });

    it('initializes plot instances after mount', async () => {
        usePlotInstanceStore.setState({ hasHydrated: true, instances: {} });

        renderHook(() =>
            usePlotInstance(
                { documentId: 'doc-1', config: { canvasId: 'canvas-1' }, onConfigChange: () => {} },
                'well_canvas',
            ),
        );

        await waitFor(() => {
            expect(usePlotInstanceStore.getState().instances['doc-1']?.canvasId).toBe('canvas-1');
        });
    });
});
