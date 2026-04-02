"""Seed curve type ranges."""


def seed_curve_ranges(conn):
    builtin_ranges = [
        ("GR", 0, 500, 0, 200, "gAPI"),
        ("RHOB", 1.0, 3.5, 1.8, 3.0, "g/cm3"),
        ("NPHI", -0.15, 1.0, -0.05, 0.45, "v/v"),
        ("RT", 0.01, 1e5, 0.1, 1000, "ohm.m"),
        ("DT", 40, 240, 50, 140, "us/ft"),
        ("CALI", 4, 30, 6, 16, "in"),
        ("PE", 0, 20, 1, 8, "b/e"),
    ]
    for ctype, min_p, max_p, min_t, max_t, unit in builtin_ranges:
        exists = conn.execute("SELECT 1 FROM curve_type_ranges WHERE curve_type = ?", [ctype]).fetchone()
        if not exists:
            conn.execute("INSERT INTO curve_type_ranges (curve_type, min_physical, max_physical, min_typical, max_typical, unit) VALUES (?, ?, ?, ?, ?, ?)", [ctype, min_p, max_p, min_t, max_t, unit])
