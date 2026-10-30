"""Sonic Processing Lab bridge: database waveforms → the STC cache contract.

``/load/commit`` stores DLIS waveform channels compactly in the
``waveform_channels`` table (see :mod:`services.waveform_store`). This module
is the lab-facing read contract: it rebuilds the in-memory
:class:`~services.acoustic_store.AcousticCache` the STC kernel consumes — the
same handle the vault-file cache path produces — straight from the database,
so waveforms can be processed later even when the original DLIS is no longer
on disk.
"""
from __future__ import annotations

import json
from typing import Any

import numpy as np

from services.acoustic_store import (
    DEFAULT_DT_US,
    DEFAULT_REF_RECEIVER,
    DEFAULT_WAVEFORM_CHANNEL,
    AcousticCache,
    AcousticStoreError,
    default_sp_m,
)
from services.waveform_store import list_waveform_channels, load_waveform_channel


def _depths_to_metres(conn, depths: np.ndarray) -> np.ndarray:
    """Project-unit depths to metres, the unit the STC kernel's cache uses."""
    from ontology import resolve_project_id
    from services.depth_units import depth_conversion_factor, project_unit_system

    unit = project_unit_system(conn, resolve_project_id(conn))
    factor = depth_conversion_factor(unit, "m")
    values = np.asarray(depths, dtype=float)
    return values if factor is None else values * factor


def _choose_stored_channel(
    channels: list[dict[str, Any]], requested: str | None
) -> dict[str, Any]:
    """Same precedence as the vault-file path: named, WFA3_MONO, *_MONO, first."""
    if requested:
        for item in channels:
            if item["channel_name"].lower() == requested.strip().lower():
                return item
        available = ", ".join(item["channel_name"] for item in channels) or "none"
        raise AcousticStoreError(
            f"Channel '{requested}' is not a stored waveform channel of this "
            f"dataset. Available: {available}."
        )
    for item in channels:
        if item["channel_name"].upper() == DEFAULT_WAVEFORM_CHANNEL:
            return item
    for item in channels:
        if item["channel_name"].upper().endswith("_MONO"):
            return item
    return channels[0]


def _shape_list(raw: Any) -> list[int]:
    try:
        parsed = json.loads(raw) if raw else []
    except (TypeError, ValueError):
        return []
    return [int(value) for value in parsed] if isinstance(parsed, list) else []


def _stored_channel(row: tuple) -> dict[str, Any]:
    """One stored channel summary, with the reason it is not processable."""
    name, shape_json, dtype, n_levels, depth_from, depth_to = row
    shape = _shape_list(shape_json)
    n_receivers = int(shape[1]) if len(shape) == 3 else None
    n_samples = int(shape[2]) if len(shape) == 3 else None
    processable = bool(n_receivers and n_receivers >= 2 and n_samples and n_samples > 0)
    if processable:
        reason = None
    elif len(shape) == 3:
        reason = "The stored gather has fewer than two receivers or no samples."
    else:
        reason = (
            f"Stored as a {len(shape)}-D array; the STC kernel needs "
            "(levels, receivers, samples)."
        )
    return {
        "channel_name": str(name),
        "shape": shape,
        "n_levels": int(n_levels),
        "n_receivers": n_receivers,
        "n_samples": n_samples,
        "value_dtype": str(dtype),
        "depth_from": depth_from,
        "depth_to": depth_to,
        "processable": processable,
        "reason": reason,
    }


def list_waveform_sources(
    conn, project_id: str | None = None
) -> dict[str, Any]:
    """Waveform channels already loaded in this project's database.

    The lab's picker consumes the same nested shape the Scope Oracle uses for
    wells → datasets → curves: wells → datasets → channels, so the three linked
    selects never flatten the tree themselves. Depths stay in project units
    (the unit the project browser shows); the STC bridge converts to metres on
    read. ``processable`` marks the channels whose stored shape is the
    ``(levels, receivers, samples)`` trace array the STC kernel reads.
    """
    from ontology import resolve_project_id
    from services.depth_units import project_unit_system

    resolved = resolve_project_id(conn, project_id)
    rows = conn.execute(
        "SELECT w.well_id, w.well_name, d.dataset_id, d.dataset_name,"
        " d.dataset_type, wc.channel_name, wc.shape, wc.value_dtype,"
        " wc.n_levels, wc.depth_from, wc.depth_to"
        " FROM waveform_channels wc"
        " JOIN datasets d ON d.dataset_id = wc.dataset_id AND d.is_active = TRUE"
        " JOIN wells w ON w.well_id = d.well_id AND w.is_active = TRUE"
        " WHERE w.project_id = ? AND wc.is_active = TRUE"
        " ORDER BY w.well_name, d.dataset_name, wc.channel_name",
        [resolved],
    ).fetchall()

    wells: dict[str, dict[str, Any]] = {}
    for row in rows:
        well = wells.setdefault(
            str(row[0]),
            {"well_id": str(row[0]), "well_name": str(row[1]), "datasets": {}},
        )
        dataset = well["datasets"].setdefault(
            str(row[2]),
            {
                "dataset_id": str(row[2]),
                "dataset_name": str(row[3]),
                "dataset_type": row[4],
                "channels": [],
            },
        )
        dataset["channels"].append(_stored_channel(row[5:]))

    output_wells = []
    dataset_count = channel_count = processable_count = 0
    for well in wells.values():
        datasets = sorted(
            well["datasets"].values(),
            key=lambda item: str(item["dataset_name"]).lower(),
        )
        for dataset in datasets:
            channels = dataset["channels"]
            dataset["default_channel"] = _choose_stored_channel(
                channels, None
            )["channel_name"]
            dataset["processable_channels"] = sum(
                1 for item in channels if item["processable"]
            )
            dataset_count += 1
            channel_count += len(channels)
            processable_count += dataset["processable_channels"]
        output_wells.append({**well, "datasets": datasets})

    return {
        "project_id": resolved,
        "unit_system": project_unit_system(conn, resolved),
        "wells": output_wells,
        "stats": {
            "wells": len(output_wells),
            "datasets": dataset_count,
            "channels": channel_count,
            "processable_channels": processable_count,
        },
    }


def waveform_cache_from_dataset(
    conn,
    dataset_id: str,
    *,
    channel_name: str | None = None,
    dt_us: float = DEFAULT_DT_US,
    ref_receiver: int = DEFAULT_REF_RECEIVER,
) -> AcousticCache:
    """Rebuild the Sonic Lab's cache contract from one dataset's stored waveforms.

    The STC kernel reads an :class:`AcousticCache` — waveforms plus metres
    depths plus a geometry manifest. This builds that handle straight from
    the ``waveform_channels`` rows, so processing later does not need the
    original DLIS on disk. Channels whose stored shape is not
    ``(levels, receivers, samples)`` are rejected plainly: the kernel
    geometry is built from a two-dimensional trace array.
    """
    channels = list_waveform_channels(conn, dataset_id)
    if not channels:
        raise AcousticStoreError("This dataset holds no waveform channels.")
    chosen = _choose_stored_channel(channels, channel_name)
    full = load_waveform_channel(conn, dataset_id, chosen["channel_name"])
    shape = [int(size) for size in full["shape"]]
    if len(shape) != 3:
        raise AcousticStoreError(
            f"Stored waveform channel '{chosen['channel_name']}' has shape "
            f"{shape}; the STC kernel needs a (levels, receivers, samples) "
            "trace array."
        )
    n_levels, n_receivers, n_samples = shape
    if n_receivers < 2 or n_samples < 1:
        raise AcousticStoreError(
            f"Stored waveform channel '{chosen['channel_name']}' has shape "
            f"{shape}; slowness-time coherence needs at least two receivers "
            "and one sample per trace."
        )
    depths_m = _depths_to_metres(conn, full["depths"])
    manifest = {
        "schema_version": 1,
        "source": {"dataset_id": dataset_id, "channel_name": chosen["channel_name"]},
        "frame": None,
        "waveform_channel": chosen["channel_name"],
        "n_levels": n_levels,
        "n_receivers": n_receivers,
        "n_samples": n_samples,
        "dt_us": float(dt_us),
        "ref_receiver": int(ref_receiver),
        "sp_m": [float(value) for value in default_sp_m(n_receivers)],
        "vendor_channels": {},
        "depth_min_m": float(depths_m[0]) if n_levels else None,
        "depth_max_m": float(depths_m[-1]) if n_levels else None,
    }
    return AcousticCache(
        directory="",
        manifest=manifest,
        waveforms=full["values"],
        depth_m=depths_m,
        vendor={},
    )
