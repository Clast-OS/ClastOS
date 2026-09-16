import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchBackendJson } from '../../lib/backendClient';
import { CANVAS1_CURVE_MAX_POINTS, fetchCurveData, listCanvases } from './api';

vi.mock('../../lib/backendClient', () => ({ fetchBackendJson: vi.fn() }));

const mockedFetch = fetchBackendJson as unknown as ReturnType<typeof vi.fn>;

describe('canvas-1.0 api client', () => {
  beforeEach(() => {
    mockedFetch.mockReset();
  });

  it('lists canvases from the shared endpoint', async () => {
    mockedFetch.mockResolvedValueOnce([]);
    await expect(listCanvases()).resolves.toEqual([]);
    expect(mockedFetch).toHaveBeenCalledWith('/canvases');
  });

  it('requests curve data with the capped max_points', async () => {
    mockedFetch.mockResolvedValueOnce({ curve_id: 'c1' });
    await fetchCurveData('c1');
    expect(mockedFetch).toHaveBeenCalledWith(
      `/curve-data/c1?max_points=${CANVAS1_CURVE_MAX_POINTS}`,
    );
    expect(CANVAS1_CURVE_MAX_POINTS).toBeLessThanOrEqual(50000);
  });

  it('encodes curve ids', async () => {
    mockedFetch.mockResolvedValueOnce({ curve_id: 'a/b' });
    await fetchCurveData('a/b');
    expect(mockedFetch).toHaveBeenCalledWith('/curve-data/a%2Fb?max_points=20000');
  });
});
