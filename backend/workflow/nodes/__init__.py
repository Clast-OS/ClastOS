from workflow.nodes.scope import NODE as scope
from workflow.nodes.vshale import NODE as vshale
from workflow.nodes.ml import CLUSTER_NODE as cluster_analysis
from workflow.nodes.ml import PCA_NODE as pca

NODE_DEFS = {node.type: node for node in (scope, vshale, pca, cluster_analysis)}

__all__ = ["NODE_DEFS"]
