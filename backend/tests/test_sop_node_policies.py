from services.sops.params import endpoint_params, policy_for_node


def test_sop_parameter_policy_can_be_overridden_per_node():
    sop = {"parameter_policy": {
        "endpoint_policy": "defaults",
        "per_node": {"user_node:vsh_sp": {"endpoint_policy": "min_max_per_zone"}},
    }}
    capability = {"node_id": "vsh_sp", "params": [
        {"id": "sp_clean", "label": "SP clean", "type": "number", "scope": "input:sp"},
        {"id": "sp_shale", "label": "SP shale", "type": "number", "scope": "input:sp"},
    ]}

    policy = policy_for_node(sop, "user_node:vsh_sp", "vsh_sp")

    assert endpoint_params(capability, policy) == {
        "sp_clean_source": "min_value",
        "sp_shale_source": "max_value",
    }


def test_sop_parameter_policy_uses_global_defaults_without_override():
    sop = {"parameter_policy": {
        "endpoint_policy": "defaults",
        "per_node": {"user_node:vsh_sp": {"endpoint_policy": "min_max_per_zone"}},
    }}

    assert policy_for_node(sop, "user_node:Vsh_ND", "Vsh_ND") == sop["parameter_policy"]
