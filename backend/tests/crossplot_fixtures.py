"""Shared crossplot test data helpers."""
import uuid

import duckdb


def build_curve_ids() -> dict[str, str]:
    return {
        "NEU": str(uuid.uuid4()), "DEN": str(uuid.uuid4()),
        "DEN_DUP": str(uuid.uuid4()), "GR": str(uuid.uuid4()),
        "RDEP": str(uuid.uuid4()), "CLUSTER": str(uuid.uuid4()),
        "NEU2": str(uuid.uuid4()), "DEN2": str(uuid.uuid4()),
        "GR2": str(uuid.uuid4()), "RDEP2": str(uuid.uuid4()),
    }


def insert_curve(conn: duckdb.DuckDBPyConnection, curve_id: str, well: str, dataset: str, name: str, original: str, unit: str, point_count: int, user_id: str) -> None:
    conn.execute(
        "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, curve_type, unit_original, unit, depth_from, depth_to, point_count, min_value, max_value, mean_value, loaded_by) VALUES (?, ?, ?, ?, ?, 'raw', ?, ?, 100.0, 102.0, ?, 0, 0, 0, ?)",
        [curve_id, dataset, well, name, original, unit, unit, point_count, user_id],
    )


def insert_all_curves(conn: duckdb.DuckDBPyConnection, curve_ids: dict, well_id: str, well2_id: str, dataset_id: str, dataset2_id: str, user_id: str) -> None:
    for key, well, ds in [("NEU", well_id, dataset_id), ("DEN", well_id, dataset_id), ("DEN_DUP", well_id, dataset_id), ("GR", well_id, dataset_id), ("RDEP", well_id, dataset_id), ("CLUSTER", well_id, dataset_id), ("NEU2", well2_id, dataset2_id), ("DEN2", well2_id, dataset2_id), ("GR2", well2_id, dataset2_id), ("RDEP2", well2_id, dataset2_id)]:
        names = {"NEU": ("NEU","NEU","V/V",5), "DEN": ("DEN","RHOZ","G/CC",5), "DEN_DUP": ("DEN","RHOZ","G/CC",3), "GR": ("GR","GR","GAPI",5), "RDEP": ("RDEP","RDEP","OHMM",5), "CLUSTER": ("CLUSTER_RF","CLUSTER_RF","ID",5), "NEU2": ("NEU","NEU","V/V",5), "DEN2": ("DEN","RHOZ","G/CC",5), "GR2": ("GR","GR","GAPI",5), "RDEP2": ("RDEP","RDEP","OHMM",5)}
        n, o, u, c = names[key]
        insert_curve(conn, curve_ids[key], well, ds, n, o, u, c, user_id)


def insert_data_rows(conn: duckdb.DuckDBPyConnection, curve_id: str, depths: list, values: list, unit: str, nullable: bool = False) -> None:
    for depth, value in zip(depths, values):
        quality = 3 if (nullable and value is None) else 0
        conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, ?, ?)", [curve_id, depth, depth, value, value, unit, quality])


def insert_all_curve_data(conn: duckdb.DuckDBPyConnection, curve_ids: dict) -> None:
    depths = [100.0, 100.5, 101.0, 101.5, 102.0]
    insert_data_rows(conn, curve_ids["NEU"], depths, [0.2, 0.25, 0.3, 0.35, None], "V/V", nullable=True)
    insert_data_rows(conn, curve_ids["DEN"], depths, [2.3, 2.32, 2.35, 2.37, 2.4], "G/CC")
    insert_data_rows(conn, curve_ids["DEN_DUP"], depths[:3], [2.3, 2.32, 2.35], "G/CC")
    insert_data_rows(conn, curve_ids["GR"], depths, [10.0, 50.0, None, 80.0, 20.0], "GAPI", nullable=True)
    insert_data_rows(conn, curve_ids["RDEP"], depths, [10.0, 20.0, 30.0, 40.0, 50.0], "OHMM")
    insert_data_rows(conn, curve_ids["CLUSTER"], depths, [0, 1, 1, 2, 2], "ID")
    insert_data_rows(conn, curve_ids["NEU2"], depths, [0.22, 0.27, 0.31, 0.36, 0.41], "V/V")
    insert_data_rows(conn, curve_ids["DEN2"], depths, [2.31, 2.33, 2.36, 2.38, 2.42], "G/CC")
    insert_data_rows(conn, curve_ids["GR2"], depths, [12.0, 52.0, 40.0, 70.0, 18.0], "GAPI")
    insert_data_rows(conn, curve_ids["RDEP2"], depths, [12.0, 22.0, 32.0, 42.0, 52.0], "OHMM")


def insert_aliases(conn: duckdb.DuckDBPyConnection) -> None:
    for original_name, mnemonic, standard, property_id, property_name, quantity in [("RHOZ","DEN","DEN","bulk_density","bulk density","bulk_density"), ("RHOB","DEN","DEN","bulk_density","bulk density","bulk_density"), ("NEU","NEU","NEU","neutron_porosity","neutron porosity","neutron_porosity"), ("RDEP","RDEP","RDEP","resistivity","resistivity","deep_resistivity"), ("GR","GR","GR","gamma_ray","gamma ray","gamma_ray")]:
        conn.execute("INSERT INTO pwls_properties (property_id, property_name, quantity_type, base_unit) VALUES (?, ?, ?, '') ON CONFLICT(property_id) DO NOTHING", [property_id, property_name, quantity])
        conn.execute("INSERT INTO aliases (alias_id, original_name, mnemonic, standard_mnemonic, pwls_property_id, pwls_tool_class, quantity_type, confidence, source) VALUES (?, ?, ?, ?, ?, '', ?, 'high', 'pwls')", [str(uuid.uuid4()), original_name, mnemonic, standard, property_id, quantity])
