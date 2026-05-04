import { useShallow } from 'zustand/react/shallow'
import { UserNodeRunOutput } from './UserNodeRunOutput'
import { useUserNodeEditorStore } from './userNodeEditorStore'

export function UserNodeEditorOutputPanel() {
  const { output, tone } = useUserNodeEditorStore(
    useShallow((state) => ({ output: state.lastRunOutput, tone: state.lastRunTone })),
  )
  return (
    <section className="space-y-2 rounded-[6px] border border-borderColor bg-base p-3">
      <div className="border-b border-borderColor pb-2">
        <h3 className="text-sm font-semibold text-white">Python Output</h3>
      </div>
      {output ? (
        <UserNodeRunOutput value={output} tone={tone === 'error' ? 'error' : undefined} />
      ) : (
        <div className="rounded-[6px] bg-surface p-3 font-jetbrains text-xs text-text-secondary">
          Preview or save the node from the Scope Oracle tab to see the latest output here.
        </div>
      )}
    </section>
  )
}
