import { useState } from 'react'
import { WorkflowBindingSection } from './WorkflowBindingSection'
import { WorkflowNodeConfigField } from './WorkflowNodeConfigField'
import { WorkflowNodeHints } from './WorkflowNodeHints'
import { WorkflowOutputConfigSection } from './WorkflowOutputConfigSection'
import { WorkflowPropertiesTabs } from './WorkflowPropertiesTabs'
import { WorkflowScopePreview } from './WorkflowScopePreview'
import { ScopeOraclePanel } from '../../workflow/components/ScopeOraclePanel'
import { VshalePropertiesPanel } from '../../workflow/components/VshalePropertiesPanel'
import type { Well } from '../../features/project-browser/types'
import type { WorkflowBindingMatch } from '../../workflow/resolveAutoBindings'
import type { WorkflowNodeRegistration } from '../../workflow/nodes/types'
import type { WorkflowNode, OutputConfig } from '../../workflow/types'

interface Props {
  workflowId: string
  nodeId: string
  activeWellId: string | null
  activeWellName: string | null
  bindings: Record<string, WorkflowBindingMatch>
  consumerConfig: Record<string, unknown> | null
  labels: Record<string, string>
  node: WorkflowNode
  wells: Well[]
  registration: WorkflowNodeRegistration
  onApplyBinding: (portId: string) => void
  onChangeField: (key: string, value: string | number | boolean | null) => void
  onChangeOutput: (config: OutputConfig) => void
}

export function WorkflowNodeProperties(props: Props) {
  const [activeTab, setActiveTab] = useState<'config' | 'save'>('config')
  const isScopeNode = props.registration.type === 'scope'
  const isVshaleNode = props.registration.type === 'vshale'
  const showsOutputConfig = props.registration.customization.outputNaming && props.node.config.writeEnabled !== false
  const showTabs = showsOutputConfig && props.registration.configFields.length > 0
  const config = <><WorkflowBindingSection bindings={props.bindings} labels={props.labels} onApply={props.onApplyBinding} />{props.registration.configFields.length > 0 && <div className="space-y-2"><p className="text-xs uppercase tracking-widest text-slate-500">Configuration</p>{props.registration.configFields.map((field) => <WorkflowNodeConfigField key={field.key} field={field} value={props.node.config[field.key]} onChange={(value) => props.onChangeField(field.key, value)} />)}</div>}</>

  return (
    <div className="space-y-4 p-4 overflow-y-auto h-full">
      {!isScopeNode && (
        <>
          <div><p className="mb-1 text-xs uppercase tracking-widest text-slate-500">{props.registration.displayName}</p><p className="text-xs text-slate-600">{props.registration.description}</p><p className="mt-2 text-[11px] text-slate-500">{props.registration.category} / {props.registration.kind}</p></div>
          <div className="space-y-2"><p className="text-xs uppercase tracking-widest text-slate-500">Customization</p><p className="text-xs text-slate-300">Config {props.registration.customization.config ? 'on' : 'off'} | Input binding {props.registration.customization.inputBinding ? 'on' : 'off'} | Output naming {props.registration.customization.outputNaming ? 'on' : 'off'}</p></div>
          <WorkflowNodeHints type={props.registration.type} activeWellId={props.activeWellId} activeWellName={props.activeWellName} />
        </>
      )}
      {props.registration.type === 'scope_well' && <WorkflowScopePreview activeWellId={props.activeWellId} computeConfig={props.consumerConfig} config={props.node.config} output={props.node.outputs.scope} wells={props.wells} />}
      {props.registration.type === 'scope' && <ScopeOraclePanel workflowId={props.workflowId} nodeId={props.nodeId} config={props.node.config} />}
      {isVshaleNode && <VshalePropertiesPanel workflowId={props.workflowId} nodeId={props.nodeId} config={props.node.config} />}
      {!isVshaleNode && (showTabs ? <><WorkflowPropertiesTabs activeTab={activeTab} onChange={setActiveTab} />{activeTab === 'config' ? config : <WorkflowOutputConfigSection value={props.node.outputConfig} onChange={props.onChangeOutput} />}</> : <>{showsOutputConfig && <WorkflowOutputConfigSection value={props.node.outputConfig} onChange={props.onChangeOutput} />}{config}</>)}
    </div>
  )
}
