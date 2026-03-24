"""Cleanup duplicate wells - keep oldest, reassign datasets and formation_tops."""

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from database.connection import get_db

def cleanup_duplicate_wells(project_path: str):
    """Find duplicate wells, keep oldest, reassign all related records."""
    db_path = os.path.join(project_path, "project.duckdb")
    if not os.path.exists(db_path):
        print(f"No database at {db_path}")
        return

    # Initialize connection
    get_db.initialize(db_path)
    conn = get_db.get_connection()

    # Find all wells grouped by name
    wells = conn.execute("""
        SELECT well_id, well_name, project_id, date_loaded
        FROM wells
        WHERE is_active = TRUE
        ORDER BY well_name, date_loaded ASC
    """).fetchall()

    # Group by well_name
    from collections import defaultdict
    wells_by_name = defaultdict(list)
    for w in wells:
        wells_by_name[w[1]].append(w)

    # Find duplicates
    duplicates_found = 0
    for well_name, well_list in wells_by_name.items():
        if len(well_list) > 1:
            duplicates_found += 1
            # Keep the first one (oldest by date_loaded)
            survivor = well_list[0]
            survivor_id = survivor[0]
            print(f"\n[CLEANUP] Well '{well_name}': keeping {survivor_id}")
            print(f"  - date_loaded: {survivor[3]}")

            # Reassign all others to survivor
            for duplicate in well_list[1:]:
                dup_id = duplicate[0]
                print(f"  - merging {dup_id} (date: {duplicate[3]})")

                # Reassign datasets
                datasets = conn.execute(
                    "SELECT dataset_id FROM datasets WHERE well_id = ?", [dup_id]
                ).fetchall()
                for ds in datasets:
                    conn.execute(
                        "UPDATE datasets SET well_id = ? WHERE dataset_id = ?",
                        [survivor_id, ds[0]]
                    )
                    print(f"    - dataset {ds[0]} reassigned")

                # Reassign formation_tops
                tops = conn.execute(
                    "SELECT top_id FROM formation_tops WHERE well_id = ?", [dup_id]
                ).fetchall()
                for top in tops:
                    conn.execute(
                        "UPDATE formation_tops SET well_id = ? WHERE top_id = ?",
                        [survivor_id, top[0]]
                    )
                    print(f"    - formation_top {top[0]} reassigned")

                # Reassign curves (via datasets already handled)
                # Soft delete the duplicate well
                conn.execute(
                    "UPDATE wells SET is_active = FALSE WHERE well_id = ?",
                    [dup_id]
                )
                print(f"    - well {dup_id} soft-deleted")

    if duplicates_found == 0:
        print("No duplicate wells found.")
    else:
        print(f"\n[CLEANUP] Merged {duplicates_found} groups of duplicate wells")

    # Also reassign formation_tops from inactive wells to active wells with same name
    # This handles historical imports where tops went to the wrong well_id
    print("\n[CLEANUP] Checking for formation_tops on inactive wells...")
    inactive_tops_fixed = 0

    # Find all active wells
    active_wells = conn.execute("""
        SELECT well_id, well_name FROM wells WHERE is_active = TRUE
    """).fetchall()

    for active_well_id, well_name in active_wells:
        # Find formation_tops on inactive wells with the same name
        inactive_tops = conn.execute("""
            SELECT ft.top_id
            FROM formation_tops ft
            JOIN wells w ON ft.well_id = w.well_id
            WHERE w.well_name = ? AND w.is_active = FALSE AND ft.well_id != ?
        """, [well_name, active_well_id]).fetchall()

        for top in inactive_tops:
            conn.execute(
                "UPDATE formation_tops SET well_id = ? WHERE top_id = ?",
                [active_well_id, top[0]]
            )
            print(f"  - formation_top {top[0]} moved to active well {active_well_id}")
            inactive_tops_fixed += 1

    if inactive_tops_fixed > 0:
        print(f"\n[CLEANUP] Moved {inactive_tops_fixed} formation_tops from inactive to active wells")

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python cleanup_duplicate_wells.py <project_path>")
        print("Example: python cleanup_duplicate_wells.py /path/to/project")
        sys.exit(1)

    project_path = sys.argv[1]
    cleanup_duplicate_wells(project_path)
