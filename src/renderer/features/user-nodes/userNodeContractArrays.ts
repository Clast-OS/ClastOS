import type { UserNodeInput, UserNodeIoType, UserNodeOutput, UserNodeParam, UserNodeParamType } from './types'

export const ioTypes: UserNodeIoType[] = ['Curve', 'DataFrame', 'Well', 'Project', 'Dataset', 'Table', 'Summary']
export const paramTypes: UserNodeParamType[] = ['string', 'number', 'boolean', 'select']

export const splitList = (value: string) => value.split(',').map((item) => item.trim()).filter(Boolean)
export const joinList = (value: string[]) => value.join(', ')

export const emptyInput = (): UserNodeInput => ({
  id: '',
  label: '',
  type: 'Curve',
  required: true,
  multiple: false,
  requirements: { dataset_types: [], measurements: [], curve_names: [] },
})

export const emptyOutput = (): UserNodeOutput => ({
  id: '',
  label: '',
  type: 'Curve',
  unit: '',
  measurement: '',
})

export const emptyParam = (): UserNodeParam => ({
  id: '',
  label: '',
  type: 'number',
  default: null,
  unit: '',
  min: null,
  max: null,
  options: [],
  scope: null,
  endpoint: null,
})

export const mapAt = <T>(items: T[], index: number, patch: Partial<T>) =>
  items.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
