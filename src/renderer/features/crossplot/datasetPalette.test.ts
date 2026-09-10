import { describe, expect, it } from 'vitest'
import { CROSSPLOT_STORE_DEFAULTS } from './crossplotStore.defaults'
import { DATASET_PALETTE } from './datasetPalette'

function hexToRgb(hex: string) {
  return [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16))
}

function minPaletteDistance(colors: string[]) {
  let min = Number.POSITIVE_INFINITY
  for (let leftIndex = 0; leftIndex < colors.length; leftIndex += 1) {
    const left = hexToRgb(colors[leftIndex])
    for (let rightIndex = leftIndex + 1; rightIndex < colors.length; rightIndex += 1) {
      const right = hexToRgb(colors[rightIndex])
      const distance = Math.sqrt(
        left.reduce((sum, channel, channelIndex) => sum + (channel - right[channelIndex]) ** 2, 0),
      )
      min = Math.min(min, distance)
    }
  }
  return min
}

describe('dataset palette', () => {
  it('keeps all picker swatches unique', () => {
    expect(new Set(DATASET_PALETTE).size).toBe(DATASET_PALETTE.length)
  })

  it('keeps auto-assigned well colors visually separated', () => {
    expect(CROSSPLOT_STORE_DEFAULTS.wellPalette).not.toContain('#8B5CF6')
    expect(minPaletteDistance(CROSSPLOT_STORE_DEFAULTS.wellPalette) > 80).toBe(true)
  })

  it('avoids near-duplicate swatches in the full picker', () => {
    expect(minPaletteDistance(DATASET_PALETTE) > 35).toBe(true)
  })

  it('uses unique auto-assigned well colors', () => {
    expect(new Set(CROSSPLOT_STORE_DEFAULTS.wellPalette).size).toBe(
      CROSSPLOT_STORE_DEFAULTS.wellPalette.length,
    )
    expect(
      CROSSPLOT_STORE_DEFAULTS.wellPalette.every((color) =>
        DATASET_PALETTE.includes(color),
      ),
    ).toBe(true)
  })
})
