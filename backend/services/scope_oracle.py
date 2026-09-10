from datetime import datetime, timezone
from typing import Dict, List, Any
from .scope_oracle_sql import get_annotated_entities_sql, get_annotated_zones_sql


def build_universe(conn, project_id: str, requirement: Dict[str, str]) -> Dict[str, Any]:
    axis = requirement["axis"]
    value = requirement["value"]

    # Flat rows: one per (well, dataset, curve) instance
    rows = conn.execute(
        get_annotated_entities_sql(axis),
        [value, project_id, project_id],
    ).fetchall()

    wells_map: Dict[str, Any] = {}
    # Keyed by dataset_name for grouping
    dataset_groups_map: Dict[str, Any] = {}
    seen_dataset_ids: set = set()
    # Keyed by curve_name for grouping
    curve_groups_map: Dict[str, Any] = {}
    seen_curve_ids: set = set()

    for r in rows:
        # r indices:
        # 0:well_id  1:well_name  2:field  3:operator
        # 4:well_satisfies  5:well_matching_count
        # 6:dataset_id  7:dataset_name  8:dataset_type
        # 9:dataset_satisfies  10:dataset_matching_count
        # 11:curve_id  12:curve_name  13:standard_mnemonic  14:measurement  15:point_count
        # 16:depth_from  17:depth_to  18:curve_satisfies

        well_id = r[0]
        if well_id not in wells_map:
            wells_map[well_id] = {
                "well_id": well_id, "well_name": r[1], "field": r[2], "operator": r[3],
                "satisfies_requirement": bool(r[4]), "matching_curve_count": r[5],
            }

        dataset_id = r[6]
        dataset_name = r[7]
        if dataset_id and dataset_id not in seen_dataset_ids:
            seen_dataset_ids.add(dataset_id)
            if dataset_name not in dataset_groups_map:
                dataset_groups_map[dataset_name] = {
                    "dataset_name": dataset_name,
                    "dataset_type": r[8],
                    "satisfies_requirement": False,
                    "instances": [],
                }
            g = dataset_groups_map[dataset_name]
            if bool(r[9]):
                g["satisfies_requirement"] = True
            g["instances"].append({"dataset_id": dataset_id, "well_id": well_id})

        curve_id = r[11]
        curve_name = r[12]
        if curve_id and curve_id not in seen_curve_ids:
            seen_curve_ids.add(curve_id)
            if curve_name not in curve_groups_map:
                curve_groups_map[curve_name] = {
                    "curve_name": curve_name,
                    "measurement": r[14],
                    "satisfies_requirement": False,
                    "instances": [],
                }
            g = curve_groups_map[curve_name]
            if bool(r[18]):
                g["satisfies_requirement"] = True
            g["instances"].append({
                "curve_id": curve_id,
                "well_id": well_id,
                "dataset_id": dataset_id,
                "dataset_name": dataset_name,
                "point_count": r[15],
                "depth_min_md": float(r[16]),
                "depth_max_md": float(r[17]),
            })

    # Compute derived counts per group
    for g in dataset_groups_map.values():
        g["well_count"] = len({i["well_id"] for i in g["instances"]})

    for g in curve_groups_map.values():
        g["instance_count"] = len(g["instances"])
        g["well_count"] = len({i["well_id"] for i in g["instances"]})

    # Annotated zones (unchanged)
    zone_rows = conn.execute(
        get_annotated_zones_sql(axis),
        [value, value, project_id],
    ).fetchall()
    zones = []
    for zr in zone_rows:
        zones.append({
            "zone_id": zr[0], "zone_name": zr[1], "top_md": zr[2], "base_md": zr[3],
            "zonation_dataset_id": zr[4], "zonation_dataset_name": zr[5], "well_id": zr[6],
            "satisfies_requirement": bool(zr[7]),
            "overlapping_curve_ids": zr[8].split(",") if zr[8] else [],
        })

    stats = {
        "total_wells": len(wells_map),
        "matching_wells": sum(1 for w in wells_map.values() if w["satisfies_requirement"]),
        "total_dataset_groups": len(dataset_groups_map),
        "matching_dataset_groups": sum(1 for g in dataset_groups_map.values() if g["satisfies_requirement"]),
        "total_curve_groups": len(curve_groups_map),
        "matching_curve_groups": sum(1 for g in curve_groups_map.values() if g["satisfies_requirement"]),
        "total_zones": len(zones),
        "zones_with_overlap": sum(1 for z in zones if z["satisfies_requirement"]),
    }

    return {
        "requirement": requirement,
        "fetched_at": datetime.now(timezone.utc).isoformat(),
        "wells": list(wells_map.values()),
        "dataset_groups": list(dataset_groups_map.values()),
        "curve_groups": list(curve_groups_map.values()),
        "zones": zones,
        "stats": stats,
    }
