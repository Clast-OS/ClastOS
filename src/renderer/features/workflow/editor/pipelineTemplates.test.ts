import { describe, expect, it } from 'vitest'
import { useWorkflowStore } from '../store'
import {
  addBenchmarkPipeline,
  addTrainPipeline,
  nextFreeRowStart,
  planBenchmarkPipelineDrop,
  planScopeAttachedDrop,
  planTrainPipelineDrop,
  quickAddNodeFromPalette,
  wantsAttachedScope,
} from './pipelineTemplates'
import { validateConnection } from './connectionValidator'

describe('planTrainPipelineDrop', () => {
  it('plans Scope + QC + Train with valid wires when no Scope exists', () => {
    const plan = planTrainPipelineDrop(false, { x: 80, y: 120 })
    expect(plan.nodes.map((node) => node.type)).toEqual(['scope', 'ml_qc_audit', 'ml_train_regressor'])
    expect(plan.nodes.map((node) => node.position)).toEqual([
      { x: 80, y: 120 },
      { x: 520, y: 120 },
      { x: 960, y: 120 },
    ])
    expect(plan.edges).toEqual([
      { sourceIndex: 0, sourcePortId: 'scope', targetIndex: 1, targetPortId: 'scope' },
      { sourceIndex: 1, sourcePortId: 'clean_scope', targetIndex: 2, targetPortId: 'scope' },
    ])
    for (const edge of plan.edges) {
      const source = plan.nodes[edge.sourceIndex]?.type ?? ''
      const target = plan.nodes[edge.targetIndex]?.type ?? ''
      expect(validateConnection(source, edge.sourcePortId, target, edge.targetPortId).valid).toBe(true)
    }
  })

  it('plans a lone Train when a Scope already exists', () => {
    const plan = planTrainPipelineDrop(true, { x: 10, y: 20 })
    expect(plan.nodes).toEqual([{ type: 'ml_train_regressor', position: { x: 10, y: 20 } }])
    expect(plan.edges).toEqual([])
  })

  it('plans Scope + QC + Benchmark with valid wires when no Scope exists', () => {
    const plan = planBenchmarkPipelineDrop(false, { x: 80, y: 120 })
    expect(plan.nodes.map((node) => node.type)).toEqual(['scope', 'ml_qc_audit', 'ml_model_benchmark'])
    expect(plan.edges).toEqual([
      { sourceIndex: 0, sourcePortId: 'scope', targetIndex: 1, targetPortId: 'scope' },
      { sourceIndex: 1, sourcePortId: 'clean_scope', targetIndex: 2, targetPortId: 'scope' },
    ])
    for (const edge of plan.edges) {
      const source = plan.nodes[edge.sourceIndex]?.type ?? ''
      const target = plan.nodes[edge.targetIndex]?.type ?? ''
      expect(validateConnection(source, edge.sourcePortId, target, edge.targetPortId).valid).toBe(true)
    }
  })

  it('plans a lone Benchmark when a Scope already exists', () => {
    const plan = planBenchmarkPipelineDrop(true, { x: 10, y: 20 })
    expect(plan.nodes).toEqual([{ type: 'ml_model_benchmark', position: { x: 10, y: 20 } }])
    expect(plan.edges).toEqual([])
  })
})

describe('nextFreeRowStart', () => {
  it('starts empty panes at the origin row', () => {
    expect(nextFreeRowStart([])).toEqual({ x: 80, y: 120 })
  })

  it('drops below existing content', () => {
    expect(nextFreeRowStart([{ x: 80, y: 120 }, { x: 520, y: 400 }])).toEqual({ x: 80, y: 660 })
  })
})

describe('addTrainPipeline', () => {
  it('drops the wired triple into an empty workflow', () => {
    const store = useWorkflowStore.getState()
    const workflowId = store.createWorkflow('Pipeline')
    const ids = addTrainPipeline(workflowId, { x: 80, y: 120 })
    expect(ids).toHaveLength(3)
    const workflow = store.getWorkflow(workflowId)
    expect(workflow?.nodes.map((node) => node.type)).toEqual(['scope', 'ml_qc_audit', 'ml_train_regressor'])
    expect(workflow?.edges).toHaveLength(2)
    const byId = new Map((workflow?.nodes ?? []).map((node) => [node.id, node.type]))
    expect(workflow?.edges.map((edge) => [
      byId.get(edge.sourceNodeId),
      edge.sourcePortId,
      byId.get(edge.targetNodeId),
      edge.targetPortId,
    ])).toEqual([
      ['scope', 'scope', 'ml_qc_audit', 'scope'],
      ['ml_qc_audit', 'clean_scope', 'ml_train_regressor', 'scope'],
    ])
  })

  it('drops a lone Train once a Scope exists', () => {
    const store = useWorkflowStore.getState()
    const workflowId = store.createWorkflow('Pipeline')
    addTrainPipeline(workflowId, { x: 80, y: 120 })
    const ids = addTrainPipeline(workflowId, { x: 10, y: 10 })
    expect(ids).toHaveLength(1)
    const workflow = store.getWorkflow(workflowId)
    expect(workflow?.nodes.filter((node) => node.type === 'scope')).toHaveLength(1)
    expect(workflow?.nodes.filter((node) => node.type === 'ml_train_regressor')).toHaveLength(2)
    expect(workflow?.edges).toHaveLength(2)
  })

  it('drops the wired Scope + QC + Benchmark triple into an empty workflow', () => {
    const store = useWorkflowStore.getState()
    const workflowId = store.createWorkflow('Pipeline')
    const ids = addBenchmarkPipeline(workflowId, { x: 80, y: 120 })
    expect(ids).toHaveLength(3)
    const workflow = store.getWorkflow(workflowId)
    expect(workflow?.nodes.map((node) => node.type)).toEqual(['scope', 'ml_qc_audit', 'ml_model_benchmark'])
    expect(workflow?.edges).toHaveLength(2)
    const byId = new Map((workflow?.nodes ?? []).map((node) => [node.id, node.type]))
    expect(workflow?.edges.map((edge) => [
      byId.get(edge.sourceNodeId),
      edge.sourcePortId,
      byId.get(edge.targetNodeId),
      edge.targetPortId,
    ])).toEqual([
      ['scope', 'scope', 'ml_qc_audit', 'scope'],
      ['ml_qc_audit', 'clean_scope', 'ml_model_benchmark', 'scope'],
    ])
  })
})

describe('quickAddNodeFromPalette', () => {
  it('no-ops without a workflow', () => {
    expect(quickAddNodeFromPalette(null, 'ml_train_regressor')).toEqual([])
    expect(quickAddNodeFromPalette('missing', 'scope')).toEqual([])
  })

  it('quick-adds ordinary nodes alone', () => {
    const store = useWorkflowStore.getState()
    const workflowId = store.createWorkflow('Pipeline')
    const ids = quickAddNodeFromPalette(workflowId, 'scope')
    expect(ids).toHaveLength(1)
    expect(store.getWorkflow(workflowId)?.nodes.map((node) => node.type)).toEqual(['scope'])
    expect(useWorkflowStore.getState().focusRequest).toMatchObject({ workflowId, nodeId: ids[0] })
  })

  it('quick-adds Benchmark with its pipeline on double-click', () => {
    const store = useWorkflowStore.getState()
    const workflowId = store.createWorkflow('Pipeline')
    const ids = quickAddNodeFromPalette(workflowId, 'ml_model_benchmark')
    expect(ids).toHaveLength(3)
    expect(store.getWorkflow(workflowId)?.nodes.map((node) => node.type)).toEqual([
      'scope',
      'ml_qc_audit',
      'ml_model_benchmark',
    ])
    // Focus the node the user picked, not the Scope the pipeline attached.
    expect(useWorkflowStore.getState().focusRequest?.nodeId).toBe(ids[2])
  })
})

describe('wantsAttachedScope', () => {
  it('attaches Scope for scope-hungry compute nodes only', () => {
    expect(wantsAttachedScope('phit')).toBe(true)
    expect(wantsAttachedScope('vshale')).toBe(true)
    expect(wantsAttachedScope('physics_prior')).toBe(true)
    expect(wantsAttachedScope('acoustic_format')).toBe(true)
    expect(wantsAttachedScope('ml_train_regressor')).toBe(false)
    expect(wantsAttachedScope('crossplot')).toBe(false)
    expect(wantsAttachedScope('scope')).toBe(false)
    expect(wantsAttachedScope('user_node:abc')).toBe(false)
    expect(wantsAttachedScope('nope')).toBe(false)
  })
})

describe('planScopeAttachedDrop', () => {
  it('plans Scope + PHIT with a valid wire when no Scope exists', () => {
    const plan = planScopeAttachedDrop('phit', false, { x: 80, y: 120 })
    expect(plan.nodes.map((node) => node.type)).toEqual(['scope', 'phit'])
    expect(plan.nodes.map((node) => node.position)).toEqual([
      { x: 80, y: 120 },
      { x: 520, y: 120 },
    ])
    expect(plan.edges).toEqual([
      { sourceIndex: 0, sourcePortId: 'scope', targetIndex: 1, targetPortId: 'scope' },
    ])
    for (const edge of plan.edges) {
      const source = plan.nodes[edge.sourceIndex]?.type ?? ''
      const target = plan.nodes[edge.targetIndex]?.type ?? ''
      expect(validateConnection(source, edge.sourcePortId, target, edge.targetPortId).valid).toBe(true)
    }
  })

  it('plans a lone PHIT when a Scope already exists', () => {
    const plan = planScopeAttachedDrop('phit', true, { x: 10, y: 20 })
    expect(plan.nodes).toEqual([{ type: 'phit', position: { x: 10, y: 20 } }])
    expect(plan.edges).toEqual([])
  })

  it('quick-adds PHIT with Scope attached, then alone once Scope exists', () => {
    const store = useWorkflowStore.getState()
    const workflowId = store.createWorkflow('Pipeline')
    const first = quickAddNodeFromPalette(workflowId, 'phit')
    expect(first).toHaveLength(2)
    expect(store.getWorkflow(workflowId)?.nodes.map((node) => node.type)).toEqual(['scope', 'phit'])
    expect(store.getWorkflow(workflowId)?.edges).toHaveLength(1)
    const second = quickAddNodeFromPalette(workflowId, 'phit')
    expect(second).toHaveLength(1)
    expect(store.getWorkflow(workflowId)?.nodes.filter((node) => node.type === 'scope')).toHaveLength(1)
    expect(store.getWorkflow(workflowId)?.nodes.filter((node) => node.type === 'phit')).toHaveLength(2)
  })
})
