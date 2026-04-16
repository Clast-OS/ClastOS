from datetime import datetime
from typing import Dict, List, Any
from .scope_oracle_sql import get_annotated_entities_sql, get_annotated_zones_sql

def build_universe(conn, project_id: str, requirement: Dict[str, str]) -> Dict[str, Any]:
    axis = requirement["axis"]
    value = requirement["value"]
    
    # 1. Fetch annotated wells, datasets, and curves
    rows = conn.execute(get_annotated_entities_sql(axis), [value]).fetchall()
    print(f"[DEBUG] Oracle SQL returned {len(rows)} rows for {axis}={value}")
    
    wells_map = {}
    datasets_map = {}
    curves = []
    
    for r in rows:
        well_id = r[0]
        if well_id not in wells_map:
            wells_map[well_id] = {
                "well_id": well_id, "well_name": r[1], "field": r[2], "operator": r[3],
                "satisfies_requirement": bool(r[4]), "matching_curve_count": r[5]
            }
        
        dataset_id = r[6]
        if dataset_id and dataset_id not in datasets_map:
            datasets_map[dataset_id] = {
                "dataset_id": dataset_id, "dataset_name": r[7], "dataset_type": r[8],
                "well_id": well_id, "satisfies_requirement": bool(r[9]), "matching_curve_count": r[10]
            }
            
        curve_id = r[11]
        if curve_id:
            curves.append({
                "curve_id": curve_id, "curve_name": r[12], "standard_mnemonic": r[13],
                "measurement": r[14], "point_count": r[15], "well_id": well_id,
                "dataset_id": dataset_id, "satisfies_requirement": bool(r[16])
            })

    print(f"[DEBUG] Map sizes: wells={len(wells_map)}, datasets={len(datasets_map)}, curves={len(curves)}")

    # 2. Fetch annotated zones
    zone_rows = conn.execute(get_annotated_zones_sql(axis), [value, value]).fetchall()
    zones = []
    for zr in zone_rows:
        zones.append({
            "zone_id": zr[0], "zone_name": zr[1], "top_md": zr[2], "base_md": zr[3],
            "zonation_dataset_id": zr[4], "well_id": zr[5], "satisfies_requirement": bool(zr[6]),
            "overlapping_curve_ids": zr[7].split(",") if zr[7] else []
        })

    # 3. Aggregated stats
    stats = {
        "total_wells": len(wells_map),
        "matching_wells": sum(1 for w in wells_map.values() if w["satisfies_requirement"]),
        "total_datasets": len(datasets_map),
        "matching_datasets": sum(1 for d in datasets_map.values() if d["satisfies_requirement"]),
        "total_curves": len(curves),
        "matching_curves": sum(1 for c in curves if c["satisfies_requirement"]),
        "total_zones": len(zones),
        "zones_with_overlap": sum(1 for z in zones if z["satisfies_requirement"])
    }

    return {
        "requirement": requirement,
        "fetched_at": datetime.utcnow().isoformat() + "Z",
        "wells": list(wells_map.values()),
        "datasets": list(datasets_map.values()),
        "curves": curves,
        "zones": zones,
        "stats": stats
    }
