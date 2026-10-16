import { useState } from 'react'
import { WorkflowBindingSection } from './WorkflowBindingSection'
import { WorkflowNodeConfigField } from './WorkflowNodeConfigField'
import { WorkflowNodeHints } from './WorkflowNodeHints'
import { WorkflowOutputConfigSection } from './WorkflowOutputConfigSection'
import { WorkflowPropertiesTabs } from './WorkflowPropertiesTabs'
import { WorkflowRunSummary } from './WorkflowRunSummary'
import { WorkflowScopePreview } from './WorkflowScopePreview'
import { CrossplotScopePanel } from '../editor/components/CrossplotScopePanel'
import { DepthAlignScopePanel } from '../editor/components/DepthAlignScopePanel'
import { ScopeOraclePanel } from '../editor/components/ScopeOraclePanel'
import { QcAuditPropertiesPanel } from '../editor/components/QcAuditPropertiesPanel'
import { QcSummaryTable, qcSummaryRows } from '../editor/components/QcSummaryTable'
import { PredictRegressorPropertiesPanel } from '../editor/components/PredictRegressorPropertiesPanel'
import { TrainRegressorPropertiesPanel } from '../editor/components/TrainRegressorPropertiesPanel'
import { UserNodeWorkflowProperties } from '../editor/components/UserNodeWorkflowProperties'
import { PhitPropertiesPanel } from '../editor/components/PhitPropertiesPanel'
import { VshalePropertiesPanel } from '../editor/components/VshalePropertiesPanel'
import { isWorkflowCrossplotViewType } from '../editor/workflowCrossplot'
import { isWorkflowDepthAlignViewType } from '../editor/workflowDepthAlign'
import { isUserNodeType } from '../editor/nodes/userNode'
import type { Well } from '../../project-browser/types'
import type { WorkflowBindingMatch } from '../editor/resolveAutoBindings'
import type { WorkflowNodeRegistration } from '../editor/nodes/types'
import type { WorkflowNode, OutputConfig } from '../editor/types'
import { isFieldVisible } from '../editor/types'

interface Props {
  workflowId: string
  nodeId: string
  activeWellId: string | null; activeWellName: string | null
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
  const isVshaleNode = props.registration.type === 'vshale'
  const isPhitNode = props.registration.type === 'phit'
  const isQcAuditNode = props.registration.type === 'ml_qc_audit'
  const isTrainRegressorNode = props.registration.type === 'ml_train_regressor'
  const isPredictRegressorNode = props.registration.type === 'ml_predict'
  const isCrossplotNode = isWorkflowCrossplotViewType(props.registration.type)
  const isDepthAlignNode = isWorkflowDepthAlignViewType(props.registration.type)
  const isUserNode = isUserNodeType(props.registration.type)
  const showsOutputConfig = props.registration.customization.outputNaming
  const showTabs = showsOutputConfig && props.registration.configFields.length > 0
  const defaultCurveName = typeof props.registration.defaultConfig.curveName === 'string' ? props.registration.defaultConfig.curveName : undefined
  const defaultWriteEnabled = typeof props.registration.defaultConfig.writeEnabled === 'boolean' ? props.registration.defaultConfig.writeEnabled : undefined
  const datasetOptions = Array.from(
    new Set(props.wells.flatMap((well) => well.datasets.map((dataset) => dataset.name)))
  ).sort((left, right) => left.localeCompare(right))
  const hasQcSummary = isQcAuditNode && qcSummaryRows(props.node.outputs).length > 0
  const save = <WorkflowOutputConfigSection
    value={props.node.outputConfig}
    onChange={props.onChangeOutput}
    datasetOptions={datasetOptions}
    curveName={typeof props.node.config.curveName === 'string' ? props.node.config.curveName : defaultCurveName}
    writeEnabled={typeof props.node.config.writeEnabled === 'boolean' ? props.node.config.writeEnabled : defaultWriteEnabled}
    onChangeCurveName={(value) => props.onChangeField('curveName', value)}
    onChangeWriteEnabled={(value) => props.onChangeField('writeEnabled', value)}
  />
  const visibleFields = props.registration.configFields.filter((field) => isFieldVisible(field, props.node.config))
  const config = <>
    <WorkflowBindingSection bindings={props.bindings} labels={props.labels} onApply={props.onApplyBinding} />
    {visibleFields.length > 0 && (
      <div className="space-y-2">
        <p className="text-xs uppercase tracking-widest text-slate-500">Configuration</p>
        {visibleFields.map((field) => (
          <WorkflowNodeConfigField key={field.key} field={field} value={props.node.config[field.key]} onChange={(value) => props.onChangeField(field.key, value)} />
        ))}
      </div>
    )}
  </>

  return (
    <div className="space-y-4 p-4 overflow-y-auto h-full">
      {props.registration.type !== 'scope' && !isCrossplotNode && !isDepthAlignNode && (
        <>
          <div><p className="mb-1 text-xs uppercase tracking-widest text-slate-500">{props.registration.displayName}</p><p className="text-xs text-slate-600">{props.registration.description}</p><p className="mt-2 text-[11px] text-slate-500">{props.registration.category} / {props.registration.kind}</p></div>
          <div className="space-y-2"><p className="text-xs uppercase tracking-widest text-slate-500">Customization</p><p className="text-xs text-slate-300">Config {props.registration.customization.config ? 'on' : 'off'} | Input binding {props.registration.customization.inputBinding ? 'on' : 'off'} | Output naming {props.registration.customization.outputNaming ? 'on' : 'off'}</p></div>
          <WorkflowNodeHints type={props.registration.type} activeWellId={props.activeWellId} activeWellName={props.activeWellName} />
        </>
      )}
      {props.registration.type === 'scope_well' && <WorkflowScopePreview activeWellId={props.activeWellId} computeConfig={props.consumerConfig} config={props.node.config} output={props.node.outputs.scope} wells={props.wells} />}
      {props.registration.type === 'scope' && <ScopeOraclePanel workflowId={props.workflowId} nodeId={props.nodeId} config={props.node.config} />}
      {isCrossplotNode && <CrossplotScopePanel workflowId={props.workflowId} nodeId={props.nodeId} />}
      {isDepthAlignNode && <DepthAlignScopePanel workflowId={props.workflowId} nodeId={props.nodeId} />}
      {isUserNode && <UserNodeWorkflowProperties workflowId={props.workflowId} nodeId={props.nodeId} type={props.registration.type} config={props.node.config} outputConfig={props.node.outputConfig} wells={props.wells} onChangeOutput={props.onChangeOutput} />}
      {isVshaleNode && (
        <>
          <WorkflowPropertiesTabs activeTab={activeTab} onChange={setActiveTab} configLabel="Models" saveLabel="Config" />
          {activeTab === 'config'
            ? <VshalePropertiesPanel workflowId={props.workflowId} nodeId={props.nodeId} config={props.node.config} />
            : save}
        </>
      )}
      {isPhitNode && (
        <>
          <WorkflowPropertiesTabs activeTab={activeTab} onChange={setActiveTab} configLabel="Models" saveLabel="Config" />
          {activeTab === 'config'
            ? <PhitPropertiesPanel workflowId={props.workflowId} nodeId={props.nodeId} config={props.node.config} />
            : save}
        </>
      )}
      {isTrainRegressorNode && (
        <TrainRegressorPropertiesPanel workflowId={props.workflowId} nodeId={props.nodeId} config={props.node.config} />
      )}
      {isQcAuditNode && (
        <>
          <WorkflowPropertiesTabs activeTab={activeTab} onChange={setActiveTab} configLabel="Select" saveLabel="Results" />
          {activeTab === 'config' ? (
            <>
              <QcAuditPropertiesPanel workflowId={props.workflowId} nodeId={props.nodeId} config={props.node.config} />
              {config}
            </>
          ) : hasQcSummary ? (
            <QcSummaryTable outputs={props.node.outputs} />
          ) : (
            <p className="text-[11px] text-slate-500">No audit results yet — run the module from the Select tab.</p>
          )}
        </>
      )}
      {isPredictRegressorNode && (
        <PredictRegressorPropertiesPanel workflowId={props.workflowId} nodeId={props.nodeId} config={props.node.config} />
      )}
      {!isVshaleNode && !isPhitNode && !isUserNode && !isCrossplotNode && !isDepthAlignNode && !isQcAuditNode && (showTabs ? <><WorkflowPropertiesTabs activeTab={activeTab} onChange={setActiveTab} />{activeTab === 'config' ? config : save}</> : <>{showsOutputConfig && save}{config}</>)}
      {!isQcAuditNode && typeof props.node.outputs?.summary !== 'undefined' && (
        <WorkflowRunSummary summary={props.node.outputs.summary} />
      )}
    </div>
  )
}
