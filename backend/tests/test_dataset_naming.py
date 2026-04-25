import duckdb

from services.dataset_naming import get_unique_dataset_name


def test_unique_dataset_name_ignores_inactive_rows():
    conn = duckdb.connect(":memory:")
    conn.execute(
        "CREATE TABLE datasets (well_id TEXT, dataset_name TEXT, is_active BOOLEAN)"
    )
    conn.execute(
        "INSERT INTO datasets VALUES "
        "('w1', 'Vsh_Results', FALSE), "
        "('w1', 'Vsh_Results_2', FALSE)"
    )
    assert get_unique_dataset_name(conn, "w1", "Vsh_Results") == "Vsh_Results"
    conn.close()


def test_unique_dataset_name_suffixes_active_rows_only():
    conn = duckdb.connect(":memory:")
    conn.execute(
        "CREATE TABLE datasets (well_id TEXT, dataset_name TEXT, is_active BOOLEAN)"
    )
    conn.execute(
        "INSERT INTO datasets VALUES "
        "('w1', 'Vsh_Results', TRUE), "
        "('w1', 'Vsh_Results_2', FALSE)"
    )
    assert get_unique_dataset_name(conn, "w1", "Vsh_Results") == "Vsh_Results_2"
    conn.close()
