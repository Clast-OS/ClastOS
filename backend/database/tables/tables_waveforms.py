"""Waveform channel table — DLIS multi-sample channels stored compactly.

Sonic waveform channels (WFA*/DWF*) are depth-indexed arrays of traces: one
log level holds a whole receiver gather, not a scalar, so the seven-column
``curve_data`` layout cannot represent them. Each loadable array channel lands
here as one row of little-endian BLOBs (int16 raw counts for integer sources,
float32 for floating sources) plus a float64 depth array in project units and
the untouched original depths — the waveform counterpart of the
``depth``/``depth_original`` pair.

Scope follows the curves convention: rows hang off a dataset (and through it
a well), never a ``project_id``.
"""


def create_waveform_channels_table(conn):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS waveform_channels (
            waveform_id TEXT PRIMARY KEY,
            dataset_id TEXT NOT NULL REFERENCES datasets(dataset_id),
            well_id TEXT NOT NULL REFERENCES wells(well_id),
            channel_name TEXT NOT NULL,
            channel_name_original TEXT NOT NULL,
            unit_original TEXT,
            description TEXT,
            dimension TEXT,
            shape TEXT NOT NULL,
            value_dtype TEXT NOT NULL,
            n_levels INTEGER NOT NULL,
            depth_from DOUBLE,
            depth_to DOUBLE,
            values BLOB NOT NULL,
            depths BLOB NOT NULL,
            depths_original BLOB NOT NULL,
            date_loaded TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            loaded_by TEXT NOT NULL REFERENCES users(user_id),
            is_active BOOLEAN NOT NULL DEFAULT TRUE
        )
    """)
