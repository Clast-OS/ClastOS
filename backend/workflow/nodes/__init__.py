from workflow.nodes.scope import NODE as scope
from workflow.nodes.vshale import NODE as vshale

NODE_DEFS = {node.type: node for node in (scope, vshale)}

__all__ = ["NODE_DEFS"]
