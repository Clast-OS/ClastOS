import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchBackendJson } from '../../lib/backendClient';
import {
  CANVAS1_CURVE_MAX_POINTS,
  fetchCurveData,
  listCanvases,
  saveCanvasRecord,
} from './api';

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

  it('POSTs directly for never-persisted canvases (no 404 probe)', async () => {
    mockedFetch.mockResolvedValueOnce({ canvas_id: 'new' });
    const doc = { canvasId: 'new' } as never;
    await saveCanvasRecord('new', 'Test', doc, 'create');
    expect(mockedFetch).toHaveBeenCalledWith('/canvases', {
      method: 'POST',
      body: JSON.stringify({ canvas_id: 'new', name: 'Test', canvas_json: doc }),
    });
  });

  it('PUTs known canvases and self-heals to POST on failure', async () => {
    const doc = { canvasId: 'known' } as never;
    mockedFetch.mockRejectedValueOnce(new Error('404')).mockResolvedValueOnce({ canvas_id: 'known' });
    await saveCanvasRecord('known', 'Test', doc, 'update');
    expect(mockedFetch).toHaveBeenNthCalledWith(1, '/canvases/known', {
      method: 'PUT',
      body: JSON.stringify({ name: 'Test', canvas_json: doc }),
    });
    expect(mockedFetch).toHaveBeenNthCalledWith(2, '/canvases', expect.anything());
  });
});
