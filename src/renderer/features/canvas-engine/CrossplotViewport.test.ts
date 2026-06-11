// @vitest-environment jsdom
import { expect, it } from 'vitest'

import { CROSSPLOT_STORE_DEFAULTS } from '../crossplot/crossplotStore.defaults'
import type { CrossplotData } from '../crossplot/types'
import { CrossplotViewport } from './CrossplotViewport'

it('includes user-node endpoints in automatic crossplot viewport bounds', () => {
  const container = document.createElement('div')
  const viewport = new CrossplotViewport(container)
  viewport.setConfig({
    ...CROSSPLOT_STORE_DEFAULTS.createDefaultChart('Endpoint Crossplot'),
    userNodeEndpointLines: [{
      id: 'nphi:rhob',
      label: 'NPHI / RHOB',
      color: '#06B6D4',
      points: [
        endpointPoint('matrix', 0, 2.65),
        endpointPoint('fluid', 1, 1),
        endpointPoint('shale', 0.35, 2.71),
      ],
    }],
  })

  viewport.resetViewport({
    wells: [],
    points: [],
    total_points: 0,
    x_range: { min: 0, max: 0.55 },
    y_range: { min: 1.6, max: 3 },
    c_range: { min: null, max: null },
    ambiguous_matches: [],
  } satisfies CrossplotData)

  expect((viewport.viewport?.xMin ?? 1) <= 0).toBe(true)
  expect((viewport.viewport?.xMax ?? 0) > 1).toBe(true)
  expect((viewport.viewport?.yMin ?? 2) < 1).toBe(true)
  expect((viewport.viewport?.yMax ?? 0) >= 3).toBe(true)
})

it('includes user-node endpoints when fitting to scatter data', () => {
  const container = document.createElement('div')
  const viewport = new CrossplotViewport(container)
  viewport.setConfig({
    ...CROSSPLOT_STORE_DEFAULTS.createDefaultChart('Endpoint Crossplot'),
    userNodeEndpointLines: [{
      id: 'nphi:rhob',
      label: 'NPHI / RHOB',
      color: '#06B6D4',
      points: [
        endpointPoint('matrix', 0, 2.65),
        endpointPoint('fluid', 1, 1),
        endpointPoint('shale', 0.35, 2.71),
      ],
    }],
  })

  viewport.fitToData([
    { x: 0, y: 2.65 },
    { x: 0.55, y: 3 },
    { x: 0.35, y: 1.6 },
  ])

  expect((viewport.viewport?.xMin ?? 1) <= 0).toBe(true)
  expect((viewport.viewport?.xMax ?? 0) > 1).toBe(true)
  expect((viewport.viewport?.yMin ?? 2) < 1).toBe(true)
  expect((viewport.viewport?.yMax ?? 0) >= 3).toBe(true)
})

function endpointPoint(label: string, x: number, y: number) {
  return {
    id: `nphi_${label}:rhob_${label}`,
    label,
    x,
    y,
    xHandle: { id: `x:nphi_${label}`, axis: 'x' as const, inputId: 'nphi', paramId: `nphi_${label}`, sourceId: `nphi_${label}_source`, manualId: `nphi_${label}_manual`, label: `NPHI ${label}` },
    yHandle: { id: `y:rhob_${label}`, axis: 'y' as const, inputId: 'rhob', paramId: `rhob_${label}`, sourceId: `rhob_${label}_source`, manualId: `rhob_${label}_manual`, label: `RHOB ${label}` },
  }
}
