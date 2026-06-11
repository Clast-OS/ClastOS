// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it } from 'vitest'

import { CROSSPLOT_STORE_DEFAULTS } from '../../crossplotStore.defaults'
import { useCrossplotStore } from '../../crossplotStore'
import { AxesPanel } from './AxesPanel'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

afterEach(() => {
  document.body.innerHTML = ''
  const chart = CROSSPLOT_STORE_DEFAULTS.createDefaultChart('Crossplot 1')
  useCrossplotStore.setState({ charts: [chart], activeChartId: chart.chartId, crossplotData: new Map(), crossplotLoading: {}, crossplotError: {}, distributionStats: new Map() })
})

it('swaps axes, limits, reverse settings, and user-node endpoint handles together', async () => {
  const chart = {
    ...CROSSPLOT_STORE_DEFAULTS.createDefaultChart('Endpoint Crossplot'),
    chartId: 'chart-1',
    xCurve: { curveId: 'nphi-1', curveName: 'NPHI' },
    yCurve: { curveId: 'rhob-1', curveName: 'RHOB' },
    xReversed: true,
    yReversed: false,
    xMin: 0.45,
    xMax: -0.15,
    yMin: 1.9,
    yMax: 2.9,
    userNodeEndpointLines: [{
      id: 'nphi:rhob',
      label: 'NPHI / RHOB',
      color: '#06B6D4',
      points: [{
        id: 'nphi_matrix:rhob_matrix',
        label: 'matrix',
        x: 0.02,
        y: 2.65,
        xHandle: { id: 'x:nphi_matrix', axis: 'x' as const, inputId: 'nphi', paramId: 'nphi_matrix', sourceId: 'nphi_matrix_source', manualId: 'nphi_matrix_manual', label: 'NPHI MATRIX' },
        yHandle: { id: 'y:rhob_matrix', axis: 'y' as const, inputId: 'rhob', paramId: 'rhob_matrix', sourceId: 'rhob_matrix_source', manualId: 'rhob_matrix_manual', label: 'RHOB MATRIX' },
      }],
    }],
  }
  useCrossplotStore.setState({ charts: [chart], activeChartId: 'chart-1', crossplotData: new Map(), crossplotLoading: {}, crossplotError: {}, distributionStats: new Map() })
  const host = document.createElement('div')
  const root = createRoot(host)
  document.body.append(host)

  await act(async () => root.render(<AxesPanel />))
  const button = Array.from(host.querySelectorAll('button')).find((item) => item.textContent?.includes('Swap X/Y axes'))
  await act(async () => {
    button?.click()
    await Promise.resolve()
  })

  const swapped = useCrossplotStore.getState().charts[0]
  expect(swapped.xCurve?.curveName).toBe('RHOB')
  expect(swapped.yCurve?.curveName).toBe('NPHI')
  expect(swapped.xReversed).toBe(false)
  expect(swapped.yReversed).toBe(true)
  expect(swapped.xMin).toBe(1.9)
  expect(swapped.xMax).toBe(2.9)
  expect(swapped.yMin).toBe(0.45)
  expect(swapped.yMax).toBe(-0.15)
  expect(swapped.userNodeEndpointLines?.[0]?.points[0]?.x).toBe(2.65)
  expect(swapped.userNodeEndpointLines?.[0]?.points[0]?.y).toBe(0.02)
  expect(swapped.userNodeEndpointLines?.[0]?.points[0]?.xHandle.paramId).toBe('rhob_matrix')
  expect(swapped.userNodeEndpointLines?.[0]?.points[0]?.yHandle.paramId).toBe('nphi_matrix')
  await act(async () => root.unmount())
})
