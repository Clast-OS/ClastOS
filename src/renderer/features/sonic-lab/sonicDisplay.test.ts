import { expect, it } from 'vitest'

import type { PicksResult } from './api'
import {
  availableModes,
  curveAtDepth,
  maxProfile,
  pickAtDepth,
  projectionImage,
  vendorReferences,
} from './sonicDisplay'

const PICKS: PicksResult = {
  mode: 'R',
  depth_m: [100, 101, 102],
  stride: 1,
  count: 3,
  P: [120, 121, null],
  S: [300, null, 320],
  P_coh: [0.8, 0.7, null],
  S_coh: [0.6, null, 0.65],
  P_tau: [900, 910, null],
  S_tau: [1800, null, 1810],
  P_despiked: [119, 121, null],
  S_despiked: [299, null, 319],
}

it('takes the maximum in-band coherence for every slowness column', () => {
  const values = new Float32Array([
    0.1, 0.2, 0.3,
    0.9, 0.4, 0.5,
  ])
  const banded = Array.from(maxProfile(values, 2, 3, [false, true])!)
  expect(banded[0]).toBeCloseTo(0.9)
  expect(banded[1]).toBeCloseTo(0.4)
  expect(banded[2]).toBeCloseTo(0.5)
  const full = Array.from(maxProfile(values, 2, 3, null)!)
  expect(full[0]).toBeCloseTo(0.9)
  expect(maxProfile(null, 2, 3, null)).toBeNull()
})

it('uses the nearest pick sample and the despiked trace', () => {
  expect(pickAtDepth(PICKS, 100.2).P).toMatchObject({ s: 119, coh: 0.8, tau: 900 })
  expect(pickAtDepth(PICKS, 100.8).P).toMatchObject({ s: 121, coh: 0.7, tau: 910 })
  expect(pickAtDepth(PICKS, 100.2).S).toMatchObject({ s: 299, coh: 0.6, tau: 1800 })
  expect(pickAtDepth(PICKS, 101).S).toBeNull()
  expect(pickAtDepth(null, 100)).toEqual({ P: null, S: null })
})

it('finds vendor reference curves at a depth', () => {
  const depths = [100, 101, 102]
  expect(curveAtDepth([118, 119, null], depths, 101.2)).toBe(119)
  expect(curveAtDepth([118, 119, null], depths, 102)).toBeNull()
  expect(vendorReferences({ depth_m: depths, curves: { dtco: [118, 119, 120] }, unit: 'us/ft' }, 101)).toEqual({
    P: 119,
    S: null,
  })
})

it('derives available modes from the run summary', () => {
  expect(availableModes({ R: {}, T: {} }, 'RT')).toEqual(['R', 'T'])
  expect(availableModes({ R: {} }, 'RT')).toEqual(['R'])
  expect(availableModes(undefined, 'T')).toEqual(['T'])
  expect(availableModes(undefined, 'RT')).toEqual(['R', 'T'])
})

it('bakes the projection palette into an RGBA image', () => {
  const image = projectionImage(
    {
      mode: 'R',
      shape: [2, 2],
      depth_m: [100, 101],
      slowness: [100, 120],
      values_b64: btoa(String.fromCharCode(0, 128, 255, 64)),
      valid_b64: btoa(String.fromCharCode(1, 1, 1, 1)),
      encoding: 'uint8_base64',
      vmin: 0,
      vmax: 1,
    },
    0.35,
    1.8,
  )
  expect(image?.width).toBe(2)
  expect(image?.height).toBe(2)
  expect(image?.data.length).toBe(16)
})
