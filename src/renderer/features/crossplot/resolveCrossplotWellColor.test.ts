import { describe, expect, it } from 'vitest';

import { resolveCrossplotWellColor } from './resolveCrossplotWellColor';

describe('resolveCrossplotWellColor', () => {
  it('keeps the existing color for a well', () => {
    expect(resolveCrossplotWellColor([{ selectionId: 'a', wellId: 'w1', wellName: 'Well 1', datasetId: 'd1', datasetName: 'Raw', color: '#123456', visible: true }], 'w1')).toBe('#123456');
  });

  it('assigns different default colors to different wells', () => {
    const first = resolveCrossplotWellColor([], 'w1');
    const second = resolveCrossplotWellColor([{ selectionId: 'a', wellId: 'w1', wellName: 'Well 1', datasetId: 'd1', datasetName: 'Raw', color: first, visible: true }], 'w2');
    expect(second).not.toBe(first);
  });
});
