"""Waveform channel persistence: compact DLIS array channels in the project DB.

The generic DLIS loader keeps scalar channels as curves; multi-sample channels
(waveforms — depth-indexed arrays of traces) land here instead. Storage is
deliberately compact: one row per channel holding little-endian BLOBs —
int16 raw counts for integer sources (the convention the validated sonic
pipeline uses), float32 for floating sources — plus a float64 depth array in
project units and the untouched original depths, the waveform counterpart of
the curve_data ``depth``/``depth_original`` pair.

The Sonic Processing Lab's read contract lives in
:mod:`services.waveform_lab`, which rebuilds the in-memory AcousticCache
the STC kernel reads from these rows.
"""
from __future__ import annotations

import json
import uuid
from typing import Any

import numpy as np

#: Storage dtypes, smallest first. Integer sources stay raw counts; floating
#: sources fall back to float32. Everything else is rejected, never mangled.
COMPACT_DTYPES = ("int16", "int32", "float32")

_INSERT_SQL = (
    "INSERT INTO waveform_channels (waveform_id, dataset_id, well_id,"
    " channel_name, channel_name_original, unit_original, description,"
    " dimension, shape, value_dtype, n_levels, depth_from, depth_to,"
    " values, depths, depths_original, date_loaded, loaded_by, is_active)"
    " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,"
    " CURRENT_TIMESTAMP, ?, TRUE)"
)


# --------------------------------------------------------------------------
# Compact encoding
# --------------------------------------------------------------------------


def compact_waveform(values: np.ndarray) -> tuple[np.ndarray, str]:
    """Cast one waveform channel to its compact storage dtype.

    Integer sources stay raw counts: int16 when the values fit (the
    SonicScanner ADC convention), int32 otherwise. Floating sources are
    stored as float32 — waveform counts do not need double precision.
    Anything else is rejected with a plain-English reason rather than
    silently mangled or inflated to float64.
    """
    array = np.asarray(values)
    if array.dtype.kind == "f":
        return array.astype(np.float32, copy=False), "float32"
    if array.dtype.kind in "iub":
        if array.size == 0:
            return array.astype(np.int16, copy=False), "int16"
        low = int(array.min())
        high = int(array.max())
        if low >= np.iinfo(np.int16).min and high <= np.iinfo(np.int16).max:
            return array.astype(np.int16, copy=False), "int16"
        if low >= np.iinfo(np.int32).min and high <= np.iinfo(np.int32).max:
            return array.astype(np.int32, copy=False), "int32"
        raise ValueError(
            f"Waveform values span {low} to {high}, outside the int32 range "
            "compact storage supports."
        )
    raise ValueError(
        f"Waveform values have dtype '{array.dtype}', which compact storage "
        "does not support (integer or floating channels only)."
    )


def prepare_waveform(channel: dict[str, Any]) -> dict[str, Any]:
    """Compact-cast one parser waveform entry before the write transaction.

    Returns the channel with compact ``values`` and a ``value_dtype`` field;
    raises ValueError with a plain-English reason when the channel cannot be
    stored compactly. ``insert_waveform_channel`` reuses the prepared pair
    instead of casting twice.
    """
    values, dtype = compact_waveform(channel["values"])
    prepared = dict(channel)
    prepared["values"] = values
    prepared["value_dtype"] = dtype
    return prepared


#: Name-form storage dtypes mapped to little-endian typestrs for the BLOBs.
_LE_TYPESTR = {"int16": "<i2", "int32": "<i4", "float32": "<f4", "float64": "<f8"}


def _to_le_bytes(array: np.ndarray, dtype: str) -> bytes:
    """C-order little-endian bytes: the compact wire format of the BLOBs."""
    values = np.ascontiguousarray(np.asarray(array)).astype(dtype)
    return values.astype(values.dtype.newbyteorder("<"), copy=False).tobytes()


def _from_le_bytes(raw: bytes, dtype: str) -> np.ndarray:
    # Read-only zero-copy views, mirroring the mmap contract of the
    # acoustic cache: callers copy when they need to write.
    return np.frombuffer(raw, dtype=np.dtype(_LE_TYPESTR[dtype]))


# --------------------------------------------------------------------------
# Writes
# --------------------------------------------------------------------------


def insert_waveform_channel(
    conn,
    *,
    dataset_id: str,
    well_id: str,
    channel: dict[str, Any],
    depths: np.ndarray,
    depths_original: np.ndarray,
    user_id: str,
) -> str:
    """Persist one waveform channel row. Caller owns the transaction.

    ``channel`` is a parser waveform entry (``values`` included);
    ``depths`` are project-unit, ``depths_original`` untouched file values,
    both ascending and already aligned with the channel's level axis.
    """
    values = np.asarray(channel["values"])
    dtype = str(channel.get("value_dtype") or "")
    if dtype not in COMPACT_DTYPES or values.dtype != np.dtype(dtype):
        values, dtype = compact_waveform(values)
    shape = [int(size) for size in np.asarray(channel["values"]).shape]
    if not shape or shape[0] < 1:
        raise ValueError(
            f"Waveform channel '{channel.get('mnemonic_original', '?')}' has "
            "no levels to store."
        )
    n_levels = int(shape[0])
    depth_array = np.asarray(depths, dtype=float)
    depth_original = np.asarray(depths_original, dtype=float)
    if depth_array.size != n_levels or depth_original.size != n_levels:
        raise ValueError(
            f"Waveform channel '{channel.get('mnemonic_original', '?')}' has "
            f"{n_levels} levels but {depth_array.size} depths; they must match."
        )
    waveform_id = str(uuid.uuid4())
    name = str(channel.get("mnemonic_standard") or channel["mnemonic_original"])
    conn.execute(
        _INSERT_SQL,
        (
            waveform_id,
            dataset_id,
            well_id,
            name,
            str(channel["mnemonic_original"]),
            str(channel.get("unit_original") or ""),
            str(channel.get("description") or ""),
            json.dumps(channel.get("dimension") or []),
            json.dumps(shape),
            dtype,
            n_levels,
            float(depth_array[0]),
            float(depth_array[-1]),
            _to_le_bytes(values, dtype),
            _to_le_bytes(depth_array, "float64"),
            _to_le_bytes(depth_original, "float64"),
            user_id,
        ),
    )
    return waveform_id


# --------------------------------------------------------------------------
# Reads
# --------------------------------------------------------------------------


def list_waveform_channels(conn, dataset_id: str) -> list[dict[str, Any]]:
    """Metadata for every active waveform channel of one dataset (no blobs)."""
    rows = conn.execute(
        "SELECT channel_name, channel_name_original, unit_original, description,"
        " dimension, shape, value_dtype, n_levels, depth_from, depth_to"
        " FROM waveform_channels WHERE dataset_id = ? AND is_active = TRUE"
        " ORDER BY channel_name",
        [dataset_id],
    ).fetchall()
    return [
        {
            "channel_name": row[0],
            "channel_name_original": row[1],
            "unit_original": row[2],
            "description": row[3],
            "dimension": _json_list(row[4]),
            "shape": _json_list(row[5]),
            "value_dtype": row[6],
            "n_levels": int(row[7]),
            "depth_from": row[8],
            "depth_to": row[9],
        }
        for row in rows
    ]


def load_waveform_channel(
    conn, dataset_id: str, channel_name: str
) -> dict[str, Any]:
    """One waveform channel with its arrays decoded back to numpy."""
    row = conn.execute(
        "SELECT channel_name, channel_name_original, unit_original, description,"
        " dimension, shape, value_dtype, n_levels, depth_from, depth_to,"
        " values, depths, depths_original"
        " FROM waveform_channels WHERE dataset_id = ? AND channel_name = ?"
        " AND is_active = TRUE",
        [dataset_id, channel_name],
    ).fetchone()
    if row is None:
        raise LookupError(
            f"Waveform channel '{channel_name}' was not found in this dataset."
        )
    shape = _json_list(row[5])
    dtype = str(row[6])
    if dtype not in COMPACT_DTYPES:
        raise ValueError(
            f"Waveform channel '{channel_name}' is stored with unsupported "
            f"dtype '{dtype}'."
        )
    return {
        "channel_name": row[0],
        "channel_name_original": row[1],
        "unit_original": row[2],
        "description": row[3],
        "dimension": _json_list(row[4]),
        "shape": shape,
        "value_dtype": dtype,
        "n_levels": int(row[7]),
        "depth_from": row[8],
        "depth_to": row[9],
        "values": _from_le_bytes(row[10], dtype).reshape(shape),
        "depths": _from_le_bytes(row[11], "float64"),
        "depths_original": _from_le_bytes(row[12], "float64"),
    }


def _json_list(raw: str | None) -> list[int]:
    try:
        parsed = json.loads(raw) if raw else []
    except ValueError:
        return []
    return [int(value) for value in parsed] if isinstance(parsed, list) else []
