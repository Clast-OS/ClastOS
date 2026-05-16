def _contract():
    return {
        "id": "sp_vsh", "name": "SP Vsh", "python_path": "logic.py", "active": True,
        "inputs": [{"id": "sp", "label": "SP", "type": "Curve", "requirements": {"measurements": ["spontaneous_potential"], "curve_names": ["SP"]}}],
        "outputs": [{"id": "VSH_SP", "label": "VSH_SP", "type": "Curve", "measurement": "volume_of_shale", "unit": "v/v"}],
        "params": [
            {"id": "sp_clean", "label": "SP clean", "type": "number", "default": -50.0, "scope": "input:sp"},
            {"id": "sp_shale", "label": "SP shale", "type": "number", "default": 0.0, "scope": "input:sp"},
        ],
    }


def _logic():
    return (
        '"""ClastOS user node skill.\n\nIntent: calculate_volume_of_shale\n'
        'Method: spontaneous_potential\nScope: full_interval, per_zone\n"""\n'
        "def run(context, inputs, params):\n"
        "    sp = inputs['sp']\n"
        "    lo, hi = float(params['sp_clean']), float(params['sp_shale'])\n"
        "    vals = [None if v is None else max(0, min(1, (float(v)-lo)/(hi-lo))) for v in sp['values']]\n"
        "    return {'curves': [{'name': 'VSH_SP', 'unit': 'v/v', 'depth': sp['depth'], 'values': vals, 'well_id': sp['well_id'], 'dataset_id': sp['dataset_id'], 'source_curve_id': sp['curve_id']}], 'summary': {'samples': len(vals)}}\n"
    )
