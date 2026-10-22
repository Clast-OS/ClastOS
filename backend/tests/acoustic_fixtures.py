"""Helpers that build a real acoustic cache directory for tests.

The waveform cache format is deliberately plain (``.npy`` + ``manifest.json``),
so tests can build one directly from the committed synthetic fixture instead of
carrying a multi-hundred-megabyte DLIS. The DLIS reader itself is exercised by
the environment-gated test in ``test_acoustic_store.py``.
"""
from __future__ import annotations

import json
import os
from typing import Any

import numpy as np

from petrophysics.acoustic.params import SONICSCANNER_SP_M

FIXTURES = os.path.join(os.path.dirname(__file__), "fixtures", "acoustic")


def synthetic_fixture() -> dict[str, np.ndarray]:
    with np.load(os.path.join(FIXTURES, "synthetic_small.npz")) as data:
        return {key: data[key] for key in data.files}


def build_cache(directory: str, *, with_vendor: bool = True) -> str:
    """Write ``waveforms.npy``/``depth_m.npy``/manifest into ``directory``."""
    fixture = synthetic_fixture()
    raw = np.ascontiguousarray(fixture["raw"].astype(np.int16))
    depth = np.ascontiguousarray(fixture["depth_m"].astype(np.float64))
    os.makedirs(directory, exist_ok=True)
    np.save(os.path.join(directory, "waveforms.npy"), raw)
    np.save(os.path.join(directory, "depth_m.npy"), depth)

    vendor_channels: dict[str, str] = {}
    if with_vendor:
        vendor = np.empty(depth.size, dtype=np.float32)
        vendor[:] = np.linspace(140.0, 90.0, depth.size)
        vendor[depth.size // 2] = np.nan
        np.save(os.path.join(directory, "dtco.npy"), vendor)
        vendor_channels["DTCO"] = "dtco"

    manifest: dict[str, Any] = {
        "schema_version": 1,
        "extractor_version": 1,
        "source": {
            "path": os.path.join(directory, "synthetic.dlis"),
            "file_name": "synthetic.dlis",
            "size": 1,
            "mtime_ns": 1,
            "sha256": "0" * 64,
        },
        "frame": "60B",
        "waveform_channel": "WFA3_MONO",
        "depth_channel": "TDEP",
        "depth_unit": "0.1 in",
        "depth_scale_m": 0.00254,
        "depth_factors": [0.1, 0.0254],
        "n_levels": int(depth.size),
        "n_receivers": int(raw.shape[1]),
        "n_samples": int(raw.shape[2]),
        "waveform_dtype": "int16",
        "dt_us": 10.0,
        "ref_receiver": 6,
        "sp_m": [float(value) for value in SONICSCANNER_SP_M],
        "tr_spacing_m": [float(value) for value in SONICSCANNER_SP_M],
        "vendor_channels": vendor_channels,
        "depth_min_m": float(depth[0]),
        "depth_max_m": float(depth[-1]),
        "created_utc": "2026-01-01T00:00:00+00:00",
        "extract_seconds": 0.0,
    }
    with open(os.path.join(directory, "manifest.json"), "w", encoding="utf-8") as handle:
        json.dump(manifest, handle, indent=2)
    return directory
