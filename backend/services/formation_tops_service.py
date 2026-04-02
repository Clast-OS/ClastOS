"""Service layer for formation tops data access."""
from typing import Dict, Any, List


def get_formation_tops_for_well(conn, well_id: str) -> List[Dict[str, Any]]:
    """Query formation tops from the text_curve_data model for a given well."""
    rows = conn.execute("""
        SELECT tcd.depth, tcd.value
        FROM text_curve_data tcd
        JOIN curves c ON tcd.curve_id = c.curve_id
        JOIN datasets d ON c.dataset_id = d.dataset_id
        WHERE d.well_id = ?
        AND d.dataset_type = 'formation_tops'
        AND c.curve_name = 'TOPS'
        ORDER BY tcd.depth ASC
    """, [well_id]).fetchall()
    return [{"depth": r[0], "formation_name": r[1]} for r in rows]
