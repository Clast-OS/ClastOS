import { memo } from 'react'
import { Layout } from 'flexlayout-react'
import 'flexlayout-react/style/dark.css'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { useDockingLayoutFactory } from './useDockingLayoutFactory'
import { useDockingLayoutModel } from './useDockingLayoutModel'
import { useDockingLayoutSave } from './useDockingLayoutSave'

function DockingLayout() {
  const activeWorkspaceId = useWorkspaceStore(s => s.activeWorkspaceId)
  const workspaces = useWorkspaceStore(s => s.workspaces)
  const workspace = workspaces.find(w => w.id === activeWorkspaceId)
  const { model, lastSavedLayoutRef } = useDockingLayoutModel(workspace)
  const handleModelChange = useDockingLayoutSave(workspace?.id, lastSavedLayoutRef)
  const factory = useDockingLayoutFactory()

  if (!workspace || !model) {
    return (
      <div style={{ position: 'absolute', inset: 0, background: 'var(--color-base)' }} className="flex items-center justify-center">
        <p className="text-slate-600 text-sm">
          Open a plot from the Plot menu above
        </p>
      </div>
    )
  }

  return (
    <div style={{
      position: 'absolute',
      top: 0, left: 0, right: 0, bottom: 0,
      background: 'var(--color-base)',
    }}>
      <Layout
        model={model}
        factory={factory}
        onModelChange={handleModelChange}
      />
    </div>
  )
}

export default memo(DockingLayout)
