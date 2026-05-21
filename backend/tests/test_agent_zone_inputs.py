from agent.tools.contextual_inputs import ActiveZoneCreateInput


def test_active_zone_create_input_orders_reversed_envelope():
    params = ActiveZoneCreateInput(
        name="Test",
        envelope_top_md=4750.0,
        envelope_base_md=4500.0,
    )
    assert params.envelope_top_md == 4500.0
    assert params.envelope_base_md == 4750.0
