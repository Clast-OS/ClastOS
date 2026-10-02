import type { GlobalExecutionMode, Workflow, WorkflowNode } from '../editor/types'

export const now = () => Date.now()

export const nextWorkflowName = (workflows: Workflow[]): string => {
  const existing = new Set(workflows.map((workflow) => workflow.name))
  let index = existing.has('Workflow 1') ? 1 : 0
  if (index === 0) return 'Workflow 1'
  while (existing.has(`Workflow ${index + 1}`)) index += 1
  return `Workflow ${index + 1}`
}

export const getGlobalMode = (nodes: WorkflowNode[]): GlobalExecutionMode => {
  if (nodes.length === 0 || nodes.every((node) => node.executionMode === 'eager')) return 'eager'
  if (nodes.every((node) => node.executionMode === 'lazy')) return 'lazy'
  return 'mixed'
}

export const updateWorkflow = (workflows: Workflow[], workflowId: string, apply: (workflow: Workflow) => Workflow) =>
  workflows.map((workflow) => (workflow.id === workflowId ? apply(workflow) : workflow))

export const touch = (workflow: Workflow, patch: Partial<Workflow>): Workflow => ({ ...workflow, ...patch, modifiedAt: now() })
