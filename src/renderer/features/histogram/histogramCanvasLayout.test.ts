import { expect, it } from 'vitest';

import { getHistogramCanvasLayout } from './histogramCanvasLayout';

it('keeps the histogram plot gutters symmetric inside the frame', () => {
  const layout = getHistogramCanvasLayout();

  expect(layout.left - layout.frameInsetX).toBe(layout.right - layout.frameInsetX);
});
