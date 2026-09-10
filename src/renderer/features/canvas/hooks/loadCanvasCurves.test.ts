import { describe, expect, it, vi, beforeEach } from 'vitest';
import { BackendRequestError, fetchBackendJson } from '../../../lib/backendClient';
import { loadCanvasCurves } from './loadCanvasCurves';

vi.mock('../../../lib/backendClient', () => {
    class MockBackendRequestError extends Error {
        public status: number;
        constructor(message: string, status: number) {
            super(message);
            this.name = 'BackendRequestError';
            this.status = status;
        }
    }
    return {
        BackendRequestError: MockBackendRequestError,
        fetchBackendJson: vi.fn(),
    };
});

type MockedFetchBackendJson = typeof fetchBackendJson & {
    mockReset: () => void;
    mockRejectedValueOnce: (error: unknown) => void;
};

const mockedFetchBackendJson = fetchBackendJson as MockedFetchBackendJson;

describe('loadCanvasCurves', () => {
    beforeEach(() => {
        mockedFetchBackendJson.mockReset();
    });

    it('keeps retryable workflow output curves on temporary 404', async () => {
        mockedFetchBackendJson.mockRejectedValueOnce(new BackendRequestError('Not Found', 404));
        const curveDataMapRef = { current: new Map() };
        const missingCurveIdsRef = { current: new Set<string>() };
        const pendingReloadCurveIdsRef = { current: new Set<string>() };

        const result = await loadCanvasCurves(
            [{ curveId: 'output-curve', wellId: 'well-1', deferMissingRemoval: true }],
            [],
            new Set(['well-1:output-curve']),
            curveDataMapRef,
            missingCurveIdsRef,
            pendingReloadCurveIdsRef,
            false,
            new AbortController().signal,
        );

        expect(result).toEqual({ missing404: [], pendingRetry: true });
        expect(missingCurveIdsRef.current.has('output-curve')).toBe(false);
        expect(pendingReloadCurveIdsRef.current.has('output-curve')).toBe(true);
    });

    it('marks ordinary 404 curves for removal', async () => {
        mockedFetchBackendJson.mockRejectedValueOnce(new BackendRequestError('Not Found', 404));
        const missingCurveIdsRef = { current: new Set<string>() };
        const pendingReloadCurveIdsRef = { current: new Set<string>() };

        const result = await loadCanvasCurves(
            [{ curveId: 'stale-curve', wellId: 'well-1' }],
            [],
            new Set(['well-1:stale-curve']),
            { current: new Map() },
            missingCurveIdsRef,
            pendingReloadCurveIdsRef,
            false,
            new AbortController().signal,
        );

        expect(result).toEqual({ missing404: ['stale-curve'], pendingRetry: false });
        expect(missingCurveIdsRef.current.has('stale-curve')).toBe(true);
        expect(pendingReloadCurveIdsRef.current.has('stale-curve')).toBe(false);
    });
});
