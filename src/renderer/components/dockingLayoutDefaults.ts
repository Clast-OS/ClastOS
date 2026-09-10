import type { IJsonModel } from 'flexlayout-react'

export const EMPTY_LAYOUT: IJsonModel = {
  global: {
    tabEnableClose: true,
    splitterSize: 4,
    tabSetEnableTabStrip: true,
  },
  borders: [],
  layout: {
    type: 'row',
    weight: 100,
    children: [{
      type: 'tabset',
      id: 'tabset-main',
      weight: 100,
      active: true,
      children: [],
    }],
  },
}
