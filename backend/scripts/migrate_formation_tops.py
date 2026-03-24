"""Migrate formation_tops to dataset+curves model.

Per D-197: formation_tops table is deprecated.
Each well's tops become a dataset with DEPT (float) and TOPS (text) curves.
"""

import sys
import os
import uuid
from datetime import datetime

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from database.connection import get_db


def migrate_formation_tops(project_path: str) -> None:
    """Migrate formation_tops rows to dataset+curves model."""
    db_path = os.path.join(project_path, "project.duckdb")
    if not os.path.exists(db_path):
        print(f"No database at {db_path}")
        return

    get_db.initialize(db_path)
    conn = get_db.get_connection()

    # Get user for loaded_by
    user_row = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()
    user_id = user_row[0] if user_row else "SYSTEM"

    # Find all formation tops grouped by well
    tops = conn.execute("""
        SELECT well_id, formation_name, top_depth_md, base_depth_md,
               group_name, lithology, confidence, method, notes
        FROM formation_tops
        WHERE is_active = TRUE
        ORDER BY well_id, top_depth_md ASC
    """).fetchall()

    if not tops:
        print("No formation tops found to migrate.")
        return

    # Group by well_id
    from collections import defaultdict
    tops_by_well = defaultdict(list)
    for top in tops:
        tops_by_well[top[0]].append(top)

    wells_migrated = 0
    tops_migrated = 0
    datasets_created = 0

    for well_id, well_tops in tops_by_well.items():
        print(f"\n[MIGRATE] Well {well_id}: {len(well_tops)} tops")

        # Check if a formation_tops dataset already exists for this well
        existing = conn.execute("""
            SELECT dataset_id FROM datasets
            WHERE well_id = ? AND dataset_type = 'formation_tops' AND is_active = TRUE
        """, [well_id]).fetchone()

        if existing:
            print(f"  - Skipping: formation_tops dataset already exists ({existing[0]})")
            continue

        # Create dataset
        dataset_id = str(uuid.uuid4())
        conn.execute("""
            INSERT INTO datasets (
                dataset_id, well_id, dataset_name, dataset_type,
                depth_type, date_loaded, loaded_by, is_active
            ) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, TRUE)
        """, [dataset_id, well_id, "Formation Tops", "formation_tops", "MD", user_id])
        print(f"  - Created dataset: {dataset_id}")
        datasets_created += 1

        # Get depth range from tops
        min_depth = min(t[2] for t in well_tops)
        max_depth = max(t[2] for t in well_tops)

        # Create DEPT curve (float)
        dept_curve_id = str(uuid.uuid4())
        conn.execute("""
            INSERT INTO curves (
                curve_id, dataset_id, well_id, curve_name, curve_type,
                unit, depth_from, depth_to, point_count,
                date_loaded, loaded_by, is_active
            ) VALUES (?, ?, ?, 'DEPT', 'float', 'm', ?, ?, ?,
                      CURRENT_TIMESTAMP, ?, TRUE)
        """, [dept_curve_id, dataset_id, well_id, min_depth, max_depth,
              len(well_tops), user_id])
        print(f"  - Created DEPT curve: {dept_curve_id}")

        # Create TOPS curve (text)
        tops_curve_id = str(uuid.uuid4())
        conn.execute("""
            INSERT INTO curves (
                curve_id, dataset_id, well_id, curve_name, curve_type,
                unit, depth_from, depth_to, point_count,
                date_loaded, loaded_by, is_active
            ) VALUES (?, ?, ?, 'TOPS', 'text', 'text', ?, ?, ?,
                      CURRENT_TIMESTAMP, ?, TRUE)
        """, [tops_curve_id, dataset_id, well_id, min_depth, max_depth,
              len(well_tops), user_id])
        print(f"  - Created TOPS curve: {tops_curve_id}")

        # Insert curve_data for DEPT
        for top in well_tops:
            depth = top[2]
            conn.execute("""
                INSERT INTO curve_data (
                    curve_id, depth, depth_original, value, value_original,
                    unit_original, quality_flag
                ) VALUES (?, ?, ?, ?, ?, 'm', 0)
            """, [dept_curve_id, depth, depth, depth, depth])

        # Insert text_curve_data for TOPS
        for top in well_tops:
            depth = top[2]
            formation_name = top[1]
            conn.execute("""
                INSERT INTO text_curve_data (
                    curve_id, depth, value, quality_flag
                ) VALUES (?, ?, ?, 0)
            """, [tops_curve_id, depth, formation_name])

        tops_migrated += len(well_tops)
        wells_migrated += 1

    print(f"\n[MIGRATE] Summary:")
    print(f"  - Migrated {tops_migrated} tops for {wells_migrated} wells")
    print(f"  - Created {datasets_created} new datasets")
    print(f"  - formation_tops table preserved (not deleted)")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python migrate_formation_tops.py <project_path>")
        print("Example: python migrate_formation_tops.py /path/to/project")
        sys.exit(1)

    project_path = sys.argv[1]
    migrate_formation_tops(project_path)
