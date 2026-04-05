
---

## Part 26: Depth-Indexed Dataset Model (Session 021)

### D-197: text_curve_data and open dataset schema

All depth-indexed data — formation tops, core,
perforations, sidewall samples, text annotations —
is stored as a dataset with any mix of float and
text curves. User can add any number of curves to
any dataset. dataset_type is a hint for display
and default behavior only, not a constraint.

Two curve data tables:
  curve_data      → existing, float values
  text_curve_data → new, text values
    (curve_id UUID, depth FLOAT, value TEXT,
     quality_flag INT DEFAULT 0)

curve_type on curves table:
  'float' → stored in curve_data (existing)
  'text'  → stored in text_curve_data (new)

dataset_type on datasets table gains:
  'formation_tops', 'core', 'perforations',
  'sidewall_samples', 'annotations'
  (existing: 'raw_las', 'interpreted', 'synthetic')

The formation_tops standalone table is deprecated
and removed after migration (TASK-025A through 025F).

| # | Decision |
|---|---|
| D-197 | text_curve_data table added. All depth-indexed data stored as dataset+curves. formation_tops table deprecated. dataset_type is a display hint not a schema constraint. User can add any number of float or text curves to any dataset. |

---

## Part 27: Workflow Engine Foundation (Session 022)

### D-200: Per-node execution mode and stale propagation

Each workflow node stores its own execution mode:
  eager | lazy

Default is eager. The workflow also stores a derived
globalExecutionMode:
  eager | lazy | mixed

When a node's config or outputs change, downstream nodes
become stale. Eager nodes are eligible for automatic
re-execution; lazy nodes wait for explicit user run.

| # | Decision |
|---|---|
| D-200 | Execution mode is stored per node with default eager. Workflow stores a derived eager/lazy/mixed summary. Downstream nodes are marked stale when upstream config or outputs change. |

### D-201: Output write policy per node

Every workflow node stores outputConfig:
  target: parent | new
  datasetName: string
  suffix: string
  onConflict: overwrite | version

Default conflict behavior is overwrite.

| # | Decision |
|---|---|
| D-201 | Output destination and conflict policy are configured per node. Default conflict handling is overwrite; versioning is opt-in. |

### D-202: Typed workflow connections

Connections are validated by typed ports, not by node name.
Compatibility is defined by a port-type matrix so new node
types can be added without changing store logic.

| # | Decision |
|---|---|
| D-202 | Workflow edges are validated by source/target port types through a compatibility matrix. Invalid type pairings are rejected with plain-English reasons. |

### D-203: Node canvas template lifecycle

Workflow-capable node registrations may declare a
defaultCanvasTemplate or null.

Node runtime stores:
  canvasState: open | closed | none
  canvasId: string | null

none means the node has not produced a canvas yet.

| # | Decision |
|---|---|
| D-203 | Canvas behavior is declared by node type through defaultCanvasTemplate. Runtime node state tracks whether a canvas is absent, open, or closed, plus the created canvas document ID. |
