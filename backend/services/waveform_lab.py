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
