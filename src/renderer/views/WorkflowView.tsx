import { useEffect } from 'react'
import { usePlotInstance } from '../hooks/usePlotInstance'
import type { PlotComponentProps } from '../plots/types'
import { useWorkflowStore } from '../stores/workflowStore'

export default function WorkflowView(props: PlotComponentProps) {
  const { documentId } = props
  const createWorkflow = useWorkflowStore((state) => state.createWorkflow)
  const setActiveWorkflow = useWorkflowStore((state) => state.setActiveWorkflow)
  const workflowCount = useWorkflowStore((state) => state.workflows.length)
  usePlotInstance(props, 'workflow')

  useEffect(() => {
    if (workflowCount !== 0) return
    const id = createWorkflow('Workflow 1')
    setActiveWorkflow(id)
  }, [createWorkflow, setActiveWorkflow, workflowCount])

  return (
    <div className="flex h-full w-full items-center justify-center bg-[#0F1117]">
      <div className="text-center">
        <p className="text-sm text-slate-500">Workflow Engine - coming in PROMPT 2</p>
        <p className="mt-2 text-xs text-slate-600">documentId: {documentId}</p>
      </div>
    </div>
  )
}
