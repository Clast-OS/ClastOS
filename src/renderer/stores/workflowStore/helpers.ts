import type { GlobalExecutionMode, Workflow, WorkflowNode } from '../../workflow/types'

export const now = () => Date.now()

export const getGlobalMode = (nodes: WorkflowNode[]): GlobalExecutionMode => {
  if (nodes.length === 0 || nodes.every((node) => node.executionMode === 'eager')) return 'eager'
  if (nodes.every((node) => node.executionMode === 'lazy')) return 'lazy'
  return 'mixed'
}

export const updateWorkflow = (workflows: Workflow[], workflowId: string, apply: (workflow: Workflow) => Workflow) =>
  workflows.map((workflow) => (workflow.id === workflowId ? apply(workflow) : workflow))

export const touch = (workflow: Workflow, patch: Partial<Workflow>): Workflow => ({ ...workflow, ...patch, modifiedAt: now() })
