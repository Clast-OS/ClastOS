"""
One-time cleanup: remove duplicate formation_tops
datasets from test project, keeping the oldest.
"""
import sys
import duckdb


def cleanup(project_path: str) -> None:
    db_path = f"{project_path}/project.duckdb"
    conn = duckdb.connect(db_path)

    datasets = conn.execute("""
        SELECT dataset_id, dataset_name, well_id
        FROM datasets
        WHERE dataset_type = 'formation_tops'
        ORDER BY dataset_id
    """).fetchall()

    seen: dict[str, str] = {}
    for dataset_id, name, well_id in datasets:
        key = f"{well_id}:{name}"
        if key not in seen:
            seen[key] = dataset_id
            print(f"Keeping: {name} ({dataset_id})")
        else:
            for table in ['curve_data', 'text_curve_data']:
                conn.execute(f"""
                    DELETE FROM {table}
                    WHERE curve_id IN (
                        SELECT curve_id FROM curves
                        WHERE dataset_id = ?
                    )
                """, [dataset_id])
            conn.execute(
                "DELETE FROM curves WHERE dataset_id = ?",
                [dataset_id]
            )
            conn.execute(
                "DELETE FROM datasets WHERE dataset_id = ?",
                [dataset_id]
            )
            print(f"Deleted duplicate: {name} ({dataset_id})")

    conn.close()
    print("Done")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python cleanup_duplicate_datasets.py <project_path>")
        sys.exit(1)
    cleanup(sys.argv[1])
