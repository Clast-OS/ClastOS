// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TabNode } from 'flexlayout-react'
import { useDockingLayoutModel } from './useDockingLayoutModel'
import type { Workspace } from '../stores/workspaceState'

function tabset(children: Array<Record<string, unknown>>) {
  return {
    global: { tabEnableClose: true },
    borders: [],
    layout: { type: 'row', children: [{ type: 'tabset', id: 'ts-1', children }] },
  }
}

function tab(id: string, config: unknown) {
  return { type: 'tab', id, name: id, component: 'probe', config }
}

function workspaceFor(layout: unknown, id = 'ws-1'): Workspace {
  return { id, name: 'Workspace', layout: layout as Workspace['layout'], createdAt: 0, modifiedAt: 0 }
}

function configOf(model: NonNullable<ReturnType<typeof useDockingLayoutModel>['model']>, id: string) {
  return (model.getNodeById(id) as TabNode).getConfig()
}

describe('useDockingLayoutModel', () => {
  it('keeps the model instance when only a tab config changes, and syncs the config in place', () => {
    const { result, rerender } = renderHook(
      ({ workspace }: { workspace: Workspace }) => useDockingLayoutModel(workspace),
      { initialProps: { workspace: workspaceFor(tabset([tab('tab-1', { value: 1 })])) } },
    )
    const model = result.current.model
    expect(model).not.toBeNull()
    expect(configOf(model!, 'tab-1')).toEqual({ value: 1 })

    const nextWorkspace = workspaceFor(tabset([tab('tab-1', { value: 2 })]))
    rerender({ workspace: nextWorkspace })

    expect(result.current.model).toBe(model)
    expect(configOf(model!, 'tab-1')).toEqual({ value: 2 })
    expect(result.current.lastSavedLayoutRef.current).toBe(JSON.stringify(nextWorkspace.layout))
  })

  it('rebuilds the model when the layout structure changes', () => {
    const { result, rerender } = renderHook(
      ({ workspace }: { workspace: Workspace }) => useDockingLayoutModel(workspace),
      { initialProps: { workspace: workspaceFor(tabset([tab('tab-1', { value: 1 })])) } },
    )
    const model = result.current.model

    rerender({ workspace: workspaceFor(tabset([tab('tab-1', { value: 1 }), tab('tab-2', {})])) })

    expect(result.current.model).not.toBe(model)
    expect(configOf(result.current.model!, 'tab-2')).toEqual({})
  })

  it('rebuilds the model when the workspace changes', () => {
    const { result, rerender } = renderHook(
      ({ workspace }: { workspace: Workspace }) => useDockingLayoutModel(workspace),
      { initialProps: { workspace: workspaceFor(tabset([tab('tab-1', { value: 1 })]), 'ws-1') } },
    )
    const model = result.current.model

    rerender({ workspace: workspaceFor(tabset([tab('tab-1', { value: 1 })]), 'ws-2') })

    expect(result.current.model).not.toBe(model)
  })
})
