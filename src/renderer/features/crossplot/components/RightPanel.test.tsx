// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CROSSPLOT_STORE_DEFAULTS } from '../crossplotStore.defaults';
import { useCrossplotStore } from '../crossplotStore';
import RightPanel from './RightPanel';

describe('RightPanel', () => {
  beforeEach(() => {
    const chart = { ...CROSSPLOT_STORE_DEFAULTS.createDefaultChart('Crossplot'), chartId: 'chart-1' };
    useCrossplotStore.setState({
      charts: [chart],
      activeChartId: chart.chartId,
      crossplotData: new Map(),
      crossplotLoading: {},
      crossplotError: {},
      distributionStats: new Map(),
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('stretches to the dock width instead of a fixed pixel width', () => {
    const { container } = render(<RightPanel />);
    const root = container.firstChild as HTMLElement;
    expect(root.className).toContain('w-full');
    expect(root.className).not.toContain('w-[280px]');
    expect(root.className).not.toContain('lg:w-[320px]');
  });

  it('renders every section without placeholder gaps', () => {
    const { container, getByText, queryByText } = render(<RightPanel />);
    expect(getByText('Filters')).toBeTruthy();
    expect(getByText('Trendlines')).toBeTruthy();
    expect(getByText('Display')).toBeTruthy();
    expect(queryByText('Showing points...')).toBeNull();
    expect(container.firstChild).toBeTruthy();
  });
});
