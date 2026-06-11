import { expect, it } from 'vitest'

import { endpointSegments } from './crossplotUserNodeEndpointOverlay'

it('closes user-node endpoint connector lines', () => {
  const points = [
    { id: 'matrix', px: 0, py: 2.65 },
    { id: 'fluid', px: 1, py: 1 },
    { id: 'shale', px: 0.35, py: 2.7 },
  ]

  const segments = endpointSegments(points)

  expect(segments.length).toBe(3)
  expect(segments[0]?.[0].id).toBe('matrix')
  expect(segments[0]?.[1].id).toBe('fluid')
  expect(segments[1]?.[0].id).toBe('fluid')
  expect(segments[1]?.[1].id).toBe('shale')
  expect(segments[2]?.[0].id).toBe('shale')
  expect(segments[2]?.[1].id).toBe('matrix')
})
