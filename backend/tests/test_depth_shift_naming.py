import uuid
from database.connection import get_db
from database.schema import init_schema
from services.depth_shift import save_shift_table, apply_shift_table


def _seed():
    get_db.initialize(':memory:')
    conn = get_db.get_connection()
    init_schema(conn)
    user_id, proj_id = str(uuid.uuid4()), str(uuid.uuid4())
    well_id, ds = str(uuid.uuid4()), str(uuid.uuid4())
    g1, r1 = str(uuid.uuid4()), str(uuid.uuid4())
    conn.execute("INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'u', 'm', 'admin')", [user_id])
    conn.execute("INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES (?, 'p', '4326', 'KB', 'm', ?, '1.0')", [proj_id, user_id])
    conn.execute("INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, 'w', ?)", [well_id, proj_id, user_id])
    conn.execute("INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_type, loaded_by) VALUES (?, ?, 'd1', 'raw', 'MD', ?)", [ds, well_id, user_id])
    for cid, name, meas in ((g1, 'GR', 'gamma_ray'), (r1, 'RHOB', 'bulk_density')):
        conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, loaded_by, measurement, measurement_source) VALUES (?, ?, ?, ?, 'raw', 'gAPI', 0, 100, 3, ?, ?, 'user')", [cid, ds, well_id, name, user_id, meas])
        for d, v in ((0.0, 10.0), (50.0, 20.0), (100.0, 30.0)):
            conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'gAPI', 0)", [cid, d, d, v, v])
    return conn, well_id, ds, g1, r1


def test_dataset_apply_keeps_curve_names():
    conn, well_id, ds, g1, r1 = _seed()
    try:
        t = save_shift_table(conn, well_id, 'tbl', [(0.0, 0.0), (100.0, 10.0)])
        res = apply_shift_table(conn, t['table_id'], ds, 'dataset', create_new_dataset=True, preserve_sampling=False)
        new_ds = res['dataset_id']
        new_name = res['dataset_name']
        assert new_name.endswith('_shifted'), new_name
        names = {r[0] for r in conn.execute("SELECT curve_name FROM curves WHERE dataset_id = ? AND is_active = TRUE", [new_ds]).fetchall()}
        assert {'GR', 'RHOB'}.issubset(names), names
        assert not any(n.endswith('_shifted') for n in names), names
        meas = {r[0]: r[1] for r in conn.execute("SELECT curve_name, measurement FROM curves WHERE dataset_id = ? AND is_active = TRUE", [new_ds]).fetchall()}
        assert meas.get('GR') == 'gamma_ray', meas
        assert meas.get('RHOB') == 'bulk_density', meas
        # MD reference curve may be added; ensure no _shifted curve names among originals
    finally:
        from database.connection import get_db
        get_db.close()


def test_curve_mode_keeps_shifted_suffix():
    conn, well_id, ds, g1, r1 = _seed()
    try:
        t = save_shift_table(conn, well_id, 'tbl', [(0.0, 0.0), (100.0, 10.0)])
        res = apply_shift_table(conn, t['table_id'], ds, 'curve', target_curve_id=g1, create_new_dataset=True, preserve_sampling=False)
        cname = res['curve_name']
        assert cname == 'GR_shifted', cname
    finally:
        from database.connection import get_db
        get_db.close()
