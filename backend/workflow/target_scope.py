from __future__ import annotations

from services.user_nodes import get_user_node
from services.workflow_vshale.scope_rows import DEFAULT_REQUIREMENT


def filter_scope_for_target(scope: object, node) -> object:
    if not isinstance(scope, dict) or not isinstance(scope.get("resolved"), list):
        return scope
    requirements = _requirements(node)
    if not requirements:
        return scope
    resolved = [row for row in scope["resolved"] if isinstance(row, dict) and any(_matches(row, req) for req in requirements)]
    return {
        **scope,
        "contract_version": "1.1" if len(requirements) > 1 else "1.0",
        "requirement": requirements[0],
        "requirements": requirements,
        "resolved": resolved,
    }


def _requirements(node) -> list[dict]:
    if node.type == "vshale":
        item = node.config.get("input_requirement") or node.config.get("inputRequirement")
        return [item if isinstance(item, dict) and item.get("value") else DEFAULT_REQUIREMENT]
    if node.type == "phit":
        return _phit_requirements(node.config)
    if node.type in {"ml_pca", "ml_cluster_analysis"}:
        return _ml_requirements(node.config)
    if node.type in {"ml_train_regressor", "ml_predict"}:
        return _regressor_requirements(node.config)
    if node.type == "physics_prior":
        return _physics_requirements(node.config)
    if not str(node.type).startswith("user_node:"):
        return []
    node_id = str(node.config.get("userNodeId") or str(node.type).split("user_node:", 1)[-1])
    record = get_user_node(node_id)
    if record is None:
        return []
    rows = []
    for item in record.inputs:
        if item.type not in {"Curve", "DataFrame", "Dataset", "Well"}:
            continue
        rows.extend({"axis": "measurement", "value": value, "source": "user_node_hint"} for value in item.requirements.measurements)
        rows.extend({"axis": "mnemonic", "value": value, "source": "user_node_hint"} for value in item.requirements.curve_names)
    seen, result = set(), []
    for item in rows:
        key = f"{item['axis']}:{str(item['value']).lower()}"
        if item["value"] and key not in seen:
            seen.add(key)
            result.append(item)
    return result


def _matches(row: dict, requirement: dict) -> bool:
    axis = str(requirement.get("axis") or "measurement").lower()
    value = str(requirement.get("value") or "").lower()
    if not value:
        return True
    item = row.get("requirement")
    if isinstance(item, dict) and str(item.get("axis") or "").lower() == axis and str(item.get("value") or "").lower() == value:
        return True
    # Tolerant: a stale config may carry the right name on the wrong axis
    # (e.g. GR_1 saved as measurement). Either field matching keeps the row
    # instead of silently dropping the well.
    if axis == "mnemonic":
        if str(row.get("curve_name") or "").lower() == value:
            return True
        return str(row.get("measurement") or row.get("quantity_type") or "").lower() == value
    if str(row.get("measurement") or row.get("quantity_type") or "").lower() == value:
        return True
    return str(row.get("curve_name") or "").lower() == value


def _feature_axis(value: str) -> str:
    if value.startswith("mnemonic:"):
        return "mnemonic"
    if value.startswith("measurement:"):
        return "measurement"
    stripped = value.split(":", 1)[-1].strip()
    # Mnemonics are UPPER_SNAKE by convention (GR, GR_1, NPHI, RHOB, DT);
    # measurements are lower_snake (gamma_ray, bulk_density, caliper, sp).
    # The old "_" heuristic misclassified versioned mnemonics like GR_1 as
    # measurements, which then matched nothing in Scope SQL.
    if stripped == stripped.upper():
        return "mnemonic"
    if stripped == stripped.lower():
        return "measurement"
    return "measurement" if "_" in stripped else "mnemonic"


def _ml_requirements(config: dict) -> list[dict]:
    # Agnostic: only explicit featureMeasurements become requirements.
    # Empty means Scope defines inputs; never fall back to hardcoded priors.
    raw = config.get("featureMeasurements")
    if isinstance(raw, str) and raw.strip():
        values = [item.strip() for item in raw.split(",") if item.strip()]
    else:
        values = []
    result = []
    for value in values:
        axis = _feature_axis(value)
        result.append({"axis": axis, "value": value.split(":", 1)[-1], "source": "ml_hint"})
    return result


def _regressor_requirements(config: dict) -> list[dict]:
    from services.workflow_regressor import regressor_requirements, train_features

    # Inherit mode: empty features means "train on whatever the Scope
    # passes" (scope requirements drive the table build). Narrowing the
    # scope to the target alone here would starve the fit, so pass through.
    if not train_features(config):
        return []
    result = []
    for value in regressor_requirements(config):
        axis = _feature_axis(value)
        result.append({"axis": axis, "value": value.split(":", 1)[-1], "source": "ml_hint"})
    return result


def _physics_requirements(config: dict) -> list[dict]:
    """Density plus target when set: the prior needs density to predict and
    the target for calibration and overlap scoring."""
    from services.workflow_physics import physics_density_feature, physics_target

    values = [physics_density_feature(config)]
    target = physics_target(config)
    if target:
        values.append(target)
    result = []
    for value in values:
        axis = _feature_axis(value)
        result.append({"axis": axis, "value": value.split(":", 1)[-1], "source": "physics_hint"})
    return result


def _phit_requirements(config: dict) -> list[dict]:
    """Density plus neutron: PHIT needs both curves from the scope."""
    from services.workflow_phit import density_feature, neutron_feature

    result = []
    for value in (density_feature(config), neutron_feature(config)):
        axis = _feature_axis(value)
        result.append({"axis": axis, "value": value.split(":", 1)[-1], "source": "phit_hint"})
    return result
