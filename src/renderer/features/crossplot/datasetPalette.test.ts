import { describe, expect, it } from 'vitest'
import { CROSSPLOT_STORE_DEFAULTS } from './crossplotStore.defaults'
import { DATASET_PALETTE } from './datasetPalette'

describe('dataset palette', () => {
  it('keeps all picker swatches unique', () => {
    expect(new Set(DATASET_PALETTE).size).toBe(DATASET_PALETTE.length)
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
