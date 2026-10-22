from workflow.nodes.acoustic import ACOUSTIC_FORMAT_NODE as acoustic_format
from workflow.nodes.acoustic import ACOUSTIC_STC_NODE as acoustic_stc
from workflow.nodes.benchmark import BENCHMARK_NODE as model_benchmark
from workflow.nodes.phit import NODE as phit
from workflow.nodes.physics import PHYSICS_PRIOR_NODE as physics_prior
from workflow.nodes.qc import QC_AUDIT_NODE as qc_audit
from workflow.nodes.scope import NODE as scope
from workflow.nodes.vshale import NODE as vshale
from workflow.nodes.ml import CLUSTER_NODE as cluster_analysis
from workflow.nodes.ml import PCA_NODE as pca
from workflow.nodes.regressor import PREDICT_NODE as predict
from workflow.nodes.regressor import TRAIN_NODE as train_regressor

NODE_DEFS = {
    node.type: node
    for node in (
        scope, vshale, phit, pca, cluster_analysis, train_regressor, predict,
        qc_audit, model_benchmark, physics_prior, acoustic_format, acoustic_stc,
    )
}

__all__ = ["NODE_DEFS"]
