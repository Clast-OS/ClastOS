import { useMemo } from 'react'
import { useCanvasStore } from '../../stores/canvasStore'
import { useProjectStore } from '../../shared/stores/projectStore'
import { usePropertiesStore } from '../../stores/propertiesStore'
import { useWorkflowStore } from '../../stores/workflowStore'
import { resolveAutoBindings } from '../../workflow/resolveAutoBindings'
import { getNodeByType } from '../../workflow/nodes'
import { WorkflowNodeProperties } from './WorkflowNodeProperties'

export default function WorkflowProperties() {
  const context = usePropertiesStore((state) => state.context)
  const node = useWorkflowStore((state) =>
    context?.type === 'workflow_node'
      ? state.getNode(context.workflowId, context.nodeId)
      : undefined
  )
  const updateNodeConfig = useWorkflowStore((state) => state.updateNodeConfig)
  const setNodeOutputConfig = useWorkflowStore((state) => state.setNodeOutputConfig)
  const wells = useProjectStore((state) => state.wells)
  const activeWellId = useCanvasStore((state) => state.activeWellId)
  const activeWellName = useCanvasStore((state) => state.activeWellName)
  const isWorkflowNode = context?.type === 'workflow_node'
  const registration = node ? getNodeByType(node.type) : null
  const bindings = useMemo(() => (registration ? resolveAutoBindings(registration, wells) : {}), [registration, wells])

  if (!isWorkflowNode) return <div className="p-4 text-xs text-slate-500">Click a node to see its properties.</div>
  if (!node || !registration) return <div className="p-4 text-xs text-slate-500">Selected node could not be resolved.</div>

  const labels = Object.fromEntries(registration.inputs.map((port) => [port.id, port.name]))
  const updateField = (key: string, value: string | number | boolean | null) => updateNodeConfig(context.workflowId, context.nodeId, { ...node.config, [key]: value })

  return <WorkflowNodeProperties
    workflowId={context.workflowId}
    nodeId={context.nodeId}
    activeWellId={activeWellId}
    activeWellName={activeWellName}
    bindings={bindings}
    consumerConfig={null}
    labels={labels}
    node={node}
    wells={wells}
    registration={registration}
    onApplyBinding={(portId) => updateField(portId, bindings[portId]?.curveId ?? '')}
    onChangeField={updateField}
    onChangeOutput={(config) => setNodeOutputConfig(context.workflowId, context.nodeId, config)}
  />
}
