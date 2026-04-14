from workflow.nodes.curve_output import NODE as curve_output
from workflow.nodes.scope import NODE as scope
from workflow.nodes.vshale import NODE as vshale

NODE_DEFS = {node.type: node for node in (scope, vshale, curve_output)}

__all__ = ["NODE_DEFS"]
