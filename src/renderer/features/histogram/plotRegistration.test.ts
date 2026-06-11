import { PLOT_REGISTRY, getPlotRegistration, getPlotsByGroup } from '../index';

test('histogram plot is registered in the analysis menu', () => {
  expect(PLOT_REGISTRY.some((plot) => plot.type === 'histogram')).toBe(true);
  expect(getPlotRegistration('histogram')?.displayName).toBe('Histogram');
  expect(getPlotsByGroup().Analysis.some((plot) => plot.type === 'histogram')).toBe(true);
});
