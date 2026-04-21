from services.curve_requirement_sql import (
    measurement_expr,
    mnemonic_expr,
    requirement_expr,
)

def get_annotated_entities_sql(axis: str) -> str:
    resolved_measurement = measurement_expr("c")
    resolved_mnemonic = mnemonic_expr("c")
    requirement = requirement_expr(axis, "c")
    return f"""
    WITH matching_curves AS (
        SELECT
            c.curve_id,
            c.curve_name,
            {resolved_mnemonic} as standard_mnemonic,
            {resolved_measurement} as measurement,
            c.point_count,
            c.depth_from,
            c.depth_to,
            c.well_id,
            c.dataset_id,
            CASE WHEN {requirement} THEN TRUE ELSE FALSE END as satisfies_requirement
        FROM curves c
        JOIN datasets d ON c.dataset_id = d.dataset_id
        JOIN wells w ON d.well_id = w.well_id
        WHERE w.project_id = ? AND w.is_active = TRUE
    ),
    well_stats AS (
        SELECT
            well_id,
            COUNT(*) FILTER (WHERE satisfies_requirement) as matching_curve_count,
            BOOL_OR(satisfies_requirement) as satisfies_requirement
        FROM matching_curves
        GROUP BY well_id
    ),
    dataset_stats AS (
        SELECT
            dataset_id,
            COUNT(*) FILTER (WHERE satisfies_requirement) as matching_curve_count,
            BOOL_OR(satisfies_requirement) as satisfies_requirement
        FROM matching_curves
        GROUP BY dataset_id
    )
    SELECT
        w.well_id, w.well_name, w.field, w.operator,
        COALESCE(ws.satisfies_requirement, FALSE) as well_satisfies,
        COALESCE(ws.matching_curve_count, 0) as well_matching_count,
        d.dataset_id, d.dataset_name, d.dataset_type,
        COALESCE(ds.satisfies_requirement, FALSE) as dataset_satisfies,
        COALESCE(ds.matching_curve_count, 0) as dataset_matching_count,
        mc.curve_id, mc.curve_name, mc.standard_mnemonic, mc.measurement, mc.point_count,
        COALESCE(mc.depth_from, 0.0) as depth_from,
        COALESCE(mc.depth_to, 0.0) as depth_to,
        COALESCE(mc.satisfies_requirement, FALSE) as curve_satisfies
    FROM wells w
    LEFT JOIN datasets d ON w.well_id = d.well_id
    LEFT JOIN matching_curves mc ON d.dataset_id = mc.dataset_id
    LEFT JOIN well_stats ws ON w.well_id = ws.well_id
    LEFT JOIN dataset_stats ds ON d.dataset_id = ds.dataset_id
    WHERE w.project_id = ? AND w.is_active = TRUE
    """

def get_annotated_zones_sql(axis: str) -> str:
    requirement = requirement_expr(axis, "c")
    return f"""
    SELECT
        zs.id as zone_id, zs.zone_name, zs.top_md, zs.base_md,
        zs.dataset_id as zonation_dataset_id, zd.name as zonation_dataset_name, zd.well_id,
        EXISTS (
            SELECT 1 FROM curves c
            WHERE c.well_id = zd.well_id
            AND {requirement}
            AND NOT (c.depth_to < zs.top_md OR c.depth_from > zs.base_md)
        ) as satisfies_requirement,
        (
            SELECT GROUP_CONCAT(c.curve_id) FROM curves c
            WHERE c.well_id = zd.well_id
            AND {requirement}
            AND NOT (c.depth_to < zs.top_md OR c.depth_from > zs.base_md)
        ) as overlapping_curve_ids
    FROM zone_slots zs
    JOIN zone_datasets zd ON zs.dataset_id = zd.id
    JOIN wells w ON zd.well_id = w.well_id
    WHERE zs.zone_name IS NOT NULL AND TRIM(zs.zone_name) <> ''
      AND w.project_id = ?
    """
