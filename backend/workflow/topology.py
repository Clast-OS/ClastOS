from __future__ import annotations

from collections import deque

from workflow.errors import WorkflowSpecError
from workflow.spec import WorkflowSpec


def topological_order(spec: WorkflowSpec) -> list[str]:
    ids = {node.id for node in spec.nodes}
    parents = {node.id: 0 for node in spec.nodes}
    edges: dict[str, list[str]] = {node.id: [] for node in spec.nodes}
    for edge in spec.edges:
        if edge.source_node_id not in ids or edge.target_node_id not in ids:
            raise WorkflowSpecError("Edge references an unknown node.")
        parents[edge.target_node_id] += 1
        edges[edge.source_node_id].append(edge.target_node_id)
    queue = deque(node_id for node_id, count in parents.items() if count == 0)
    order: list[str] = []
    while queue:
        node_id = queue.popleft()
        order.append(node_id)
        for child in edges[node_id]:
            parents[child] -= 1
            if parents[child] == 0:
                queue.append(child)
    if len(order) != len(spec.nodes):
        raise WorkflowSpecError("Workflow graph contains a cycle.")
    return order
