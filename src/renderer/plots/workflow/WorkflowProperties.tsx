import { useMemo } from 'react'
import { useProjectStore } from '../../shared/stores/projectStore'
import { usePropertiesStore } from '../../stores/propertiesStore'
import { useWorkflowStore } from '../../stores/workflowStore'
import { getNodeByType } from '../../workflow/nodes'
import { resolveAutoBindings } from '../../workflow/resolveAutoBindings'
import { WorkflowBindingSection } from './WorkflowBindingSection'
import { WorkflowNodeConfigField } from './WorkflowNodeConfigField'
import { WorkflowOutputConfigSection } from './WorkflowOutputConfigSection'

export default function WorkflowProperties() {
  const context = usePropertiesStore((state) => state.context)
  const getNode = useWorkflowStore((state) => state.getNode)
  const updateNodeConfig = useWorkflowStore((state) => state.updateNodeConfig)
  const setNodeOutputConfig = useWorkflowStore((state) => state.setNodeOutputConfig)
  const wells = useProjectStore((state) => state.wells)
  const isWorkflowNode = context?.type === 'workflow_node'
  const node = isWorkflowNode ? getNode(context.workflowId, context.nodeId) : undefined
  const registration = node ? getNodeByType(node.type) : null
  const bindings = useMemo(() => registration ? resolveAutoBindings(registration, wells) : {}, [registration, wells])
  if (!isWorkflowNode) return <div className="p-4 text-xs text-slate-500">Click a node to see its properties.</div>
  if (!node || !registration) return null
  const workflowContext = context
  const labels = Object.fromEntries(registration.inputs.map((port) => [port.id, port.name]))
  const updateField = (key: string, value: string | number | boolean | null) => updateNodeConfig(workflowContext.workflowId, workflowContext.nodeId, { ...node.config, [key]: value })

  return (
    <div className="space-y-4 p-4">
      <div>
        <p className="mb-1 text-xs uppercase tracking-widest text-slate-500">{registration.displayName}</p>
        <p className="text-xs text-slate-600">{registration.description}</p>
        <p className="mt-2 text-[11px] text-slate-500">{registration.category} / {registration.kind}</p>
      </div>
      <div className="space-y-2">
        <p className="text-xs uppercase tracking-widest text-slate-500">Customization</p>
        <p className="text-xs text-slate-300">Config {registration.customization.config ? 'on' : 'off'} | Input binding {registration.customization.inputBinding ? 'on' : 'off'} | Output naming {registration.customization.outputNaming ? 'on' : 'off'}</p>
      </div>
      {registration.customization.outputNaming && <WorkflowOutputConfigSection value={node.outputConfig} onChange={(config) => setNodeOutputConfig(workflowContext.workflowId, workflowContext.nodeId, config)} />}
      <WorkflowBindingSection bindings={bindings} labels={labels} onApply={(portId) => updateField(portId, bindings[portId]?.curveId ?? '')} />
      {registration.configFields.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-widest text-slate-500">Configuration</p>
          {registration.configFields.map((field) => <WorkflowNodeConfigField key={field.key} field={field} value={node.config[field.key]} onChange={(value) => updateField(field.key, value)} />)}
        </div>
      )}
    </div>
  )
}
