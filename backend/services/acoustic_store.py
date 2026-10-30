"""Acoustic waveform cache: one DLIS pass into plain ``.npy`` files.

SonicScanner DLIS frames carry every waveform as a multi-sample channel
(``WFA3_MONO`` is ``[1, 13, 512]`` in the reference file), which the generic
curve loader deliberately skips. This module owns the dedicated path for them.
Recordings with a different sample count (e.g. a 13 x 1000 @ 20 µs Monopole
P&S Standard capture) are cached with the same layout; the STC kernel reads
``dt_us`` and ``ref_receiver`` from the manifest instead of assuming geometry.

Layout under ``<project>/acoustic_cache/<key>/``::

    waveforms.npy   int16   (n_levels, n_receivers, n_samples)   mmap-able
    depth_m.npy     float64 (n_levels,)                          ascending
    dtco.npy        float32 (n_levels,)                          vendor reference
    dtsm.npy        float32 (n_levels,)
    dtco3.npy ...                                               labelled vendor logs
    manifest.json

Why plain ``.npy`` instead of zarr/parquet: the STC workers read a contiguous
depth slab, ``np.load(..., mmap_mode='r')`` gives that for free with zero new
dependencies, and the file is inspectable with tools the project already ships.

Invalidation is ``(size, mtime_ns)`` first and ``sha256`` only when the cheap
check disagrees, so opening a 1.35 GB file does not hash it every time. A cache
is also rebuilt when the requested frame, channel, depth channel, sample
interval, or reference receiver differ from what the manifest recorded.

The extraction conventions are the ones the validated standalone pipeline uses
(``build_stc_store.py``): float curves get NaN for missing values (raw null
``-999.25`` and ``<= 0``), waveforms stay raw counts, depth is
``TDEP * 0.1 * 0.0254`` metres sorted ascending with the same sort applied to
every array.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import tempfile
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Callable, Iterable

import numpy as np

from petrophysics.acoustic.params import SONICSCANNER_SP_M

SCHEMA_VERSION = 1
EXTRACTOR_VERSION = 1

DEFAULT_FRAME = "60B"
DEFAULT_DEPTH_CHANNEL = "TDEP"
DEFAULT_WAVEFORM_CHANNEL = "WFA3_MONO"
DEFAULT_DT_US = 10.0
DEFAULT_REF_RECEIVER = 6

#: Vendor curves carried alongside the waveforms for QC and comparison only.
#: They are never used to seed, gate, or correct an STC pick.
VENDOR_CURVES = ("DTCO", "DTSM", "DTCO3", "DTSH3", "DTSH5", "DTSH6")

DEPTH_UNIT_TO_M = {
    "m": 1.0,
    "metre": 1.0,
    "meter": 1.0,
    "ft": 0.3048,
    "in": 0.0254,
    "cm": 0.01,
    "mm": 0.001,
}

_WAVEFORM_PREFIXES = ("WFA", "DWF")
_SHA_CHUNK = 8 * 1024 * 1024

Progress = Callable[[float, str], None]


class AcousticStoreError(RuntimeError):
    """A problem the user can act on: wrong frame, missing channel, bad cache."""


# --------------------------------------------------------------------------
# Cache location and manifest
# --------------------------------------------------------------------------


def cache_dir(project_path: str, key: str) -> str:
    """Directory holding the cache for one source file.

    ``key`` is normally the vault ``file_id``. It is sanitised because it ends
    up as a path segment.
    """
    safe = re.sub(r"[^A-Za-z0-9._-]+", "_", str(key))
    # Collapse dot runs so a key can never look like "." or ".." to the OS.
    safe = re.sub(r"\.{2,}", "_", safe).strip("._-") or "source"
    return os.path.join(project_path, "acoustic_cache", safe)


def read_manifest(directory: str) -> dict[str, Any] | None:
    path = os.path.join(directory, "manifest.json")
    if not os.path.isfile(path):
        return None
    try:
        with open(path, "r", encoding="utf-8") as handle:
            manifest = json.load(handle)
    except (OSError, ValueError):
        return None
    if not isinstance(manifest, dict):
        return None
    if manifest.get("schema_version") != SCHEMA_VERSION:
        return None
    return manifest


def _write_manifest(directory: str, manifest: dict[str, Any]) -> None:
    os.makedirs(directory, exist_ok=True)
    _atomic_write_json(os.path.join(directory, "manifest.json"), manifest)


def _atomic_write_json(path: str, payload: dict[str, Any]) -> None:
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    handle = tempfile.NamedTemporaryFile(
        "w", encoding="utf-8", dir=os.path.dirname(path) or ".",
        prefix=".manifest-", suffix=".tmp", delete=False,
    )
    try:
        json.dump(payload, handle, indent=2, sort_keys=True)
        handle.write("\n")
        handle.flush()
        os.fsync(handle.fileno())
    finally:
        handle.close()
    os.replace(handle.name, path)


def _atomic_save_npy(path: str, array: np.ndarray) -> None:
    """Write via a temp file so a crash cannot leave a truncated array."""
    directory = os.path.dirname(path) or "."
    os.makedirs(directory, exist_ok=True)
    handle = tempfile.NamedTemporaryFile(
        dir=directory, prefix=".tmp-", suffix=".npy", delete=False
    )
    handle.close()
    try:
        np.save(handle.name, np.ascontiguousarray(array), allow_pickle=False)
        os.replace(handle.name, path)
    except BaseException:
        try:
            os.unlink(handle.name)
        except OSError:
            pass
        raise


def file_sha256(path: str, progress: Progress | None = None) -> str:
    digest = hashlib.sha256()
    total = max(1, os.path.getsize(path))
    seen = 0
    with open(path, "rb") as handle:
        while True:
            block = handle.read(_SHA_CHUNK)
            if not block:
                break
            digest.update(block)
            seen += len(block)
            if progress and total > _SHA_CHUNK:
                progress(0.02 * seen / total, "Fingerprinting the DLIS file")
    return digest.hexdigest()


def _stat_fingerprint(path: str) -> dict[str, Any]:
    stat = os.stat(path)
    return {"size": int(stat.st_size), "mtime_ns": int(stat.st_mtime_ns)}


def cache_is_current(directory: str, source_path: str) -> bool:
    """Cheap validity check: manifest exists, arrays exist, stat unchanged."""
    manifest = read_manifest(directory)
    if manifest is None:
        return False
    source = manifest.get("source") or {}
    try:
        stat = _stat_fingerprint(source_path)
    except OSError:
        return False
    if source.get("size") != stat["size"] or source.get("mtime_ns") != stat["mtime_ns"]:
        return False
    required = ["waveforms.npy", "depth_m.npy"]
    return all(os.path.isfile(os.path.join(directory, name)) for name in required)


def _verify_or_rebuild(directory: str, source_path: str) -> bool:
    """True when the cached content still matches the source after a stat change."""
    manifest = read_manifest(directory)
    if manifest is None:
        return False
    expected = (manifest.get("source") or {}).get("sha256")
    if not expected:
        return False
    try:
        actual = file_sha256(source_path)
    except OSError:
        return False
    if actual != expected:
        return False
    manifest["source"].update(_stat_fingerprint(source_path))
    _write_manifest(directory, manifest)
    return True


# --------------------------------------------------------------------------
# DLIS inspection
# --------------------------------------------------------------------------


def _require_dlisio() -> Any:
    try:
        from dlisio import dlis as dlis_mod
    except ImportError as exc:  # pragma: no cover - dependency is declared
        raise AcousticStoreError(
            "DLIS support needs the 'dlisio' package. Install it with: pip install dlisio"
        ) from exc
    return dlis_mod


def _frame_name(frame: Any) -> str:
    # Mirrors backend/loaders/dlis_parser.py so names match everywhere.
    fingerprint = getattr(frame, "fingerprint", "") or ""
    if "-I." in fingerprint:
        return fingerprint.split("-I.", 1)[1].split("-O.", 1)[0]
    text = repr(frame)
    if text.startswith("Frame(") and text.endswith(")"):
        return text[len("Frame("):-1]
    return text or "FRAME"


_DEPTH_INDEX_TYPES = frozenset({
    "BOREHOLE-DEPTH", "VERTICAL-DEPTH", "MEASURED-DEPTH",
    "BOREHOLE-TIME", "VERTICAL-TIME",
})


def _channel_shape(channel: Any) -> list[int]:
    dimension = getattr(channel, "dimension", None) or []
    try:
        return [int(value) for value in dimension]
    except (TypeError, ValueError):
        return []


def _channel_us_attribute(channel: Any, needles: tuple[str, ...]) -> float | None:
    """Declared waveform timing (µs) from vendor channel attributes, if any.

    SonicScanner files record the recording trajectory ("Waveform start",
    "Waveform step") as extra channel attributes that dlisio surfaces verbatim;
    DLIS itself has no standard waveform-rate field. The scan is advisory: no
    match, an odd unit, or an unreadable value all return ``None`` and nothing
    downstream changes. Values are only trusted when the attached unit states
    microseconds (or is absent).
    """
    try:
        attributes = dict(getattr(channel, "attributes", None) or {})
    except Exception:
        return None
    if not attributes:
        return None
    for key, value in attributes.items():
        text = str(key).lower()
        if not any(needle in text for needle in needles):
            continue
        number = _number_with_us_unit(value)
        if number is not None:
            return number
    return None


def _number_with_us_unit(value: Any) -> float | None:
    """The first numeric element of an attribute whose unit says microseconds."""
    candidates = value if isinstance(value, (list, tuple)) else [value]
    for item in candidates:
        units = ""
        if isinstance(item, (list, tuple)) and len(item) == 2:
            units = str(item[-1] or "").lower()
            item = item[0]
        try:
            number = float(item)
        except (TypeError, ValueError):
            continue
        if not units or "us" in units or "µs" in units or "micros" in units:
            return number
    return None


def _is_waveform_shape(dimension: Iterable[int]) -> bool:
    """A waveform channel is a depth-indexed array of traces."""
    dims = [d for d in dimension if d != 1]
    return len(dims) >= 2


def _waveform_channels(frame: Any) -> list[dict[str, Any]]:
    out = []
    for channel in getattr(frame, "channels", []) or []:
        name = str(getattr(channel, "name", "") or "")
        if not name.upper().startswith(_WAVEFORM_PREFIXES):
            continue
        dims = _channel_shape(channel)
        entry = {
            "name": name,
            "unit": str(getattr(channel, "units", "") or ""),
            "description": str(getattr(channel, "long_name", "") or ""),
            "dimension": dims,
            "loadable": _is_waveform_shape(dims),
        }
        declared_start = _channel_us_attribute(channel, ("start",))
        declared_step = _channel_us_attribute(channel, ("step", "sample", "period"))
        if declared_start is not None:
            entry["waveform_start_us"] = declared_start
        if declared_step is not None:
            entry["waveform_step_us"] = declared_step
        out.append(entry)
    return out


def inspect_dlis(
    full_path: str,
    logical_file_index: int = 0,
    frame_name: str | None = None,
) -> dict[str, Any]:
    """Header-only structure report: frames, channels, tools, waveform geometry.

    Reads metadata objects plus the frame index span — never the bulk data.
    This is what drives frame/channel dropdowns in the Sonic Lab and the
    Acoustic Formatter's source gate.
    """
    dlis_mod = _require_dlisio()
    if not os.path.isfile(full_path):
        raise AcousticStoreError(f"DLIS file not found: {full_path}")

    try:
        context = dlis_mod.load(full_path)
    except Exception as exc:
        raise AcousticStoreError(
            f"Could not read DLIS file '{os.path.basename(full_path)}': {exc}"
        ) from exc

    with context as physical_file:
        logical_files = list(physical_file)
        if not logical_files:
            raise AcousticStoreError("No logical files were found in this DLIS file.")
        if not 0 <= logical_file_index < len(logical_files):
            raise AcousticStoreError(
                f"Logical file {logical_file_index} is out of range "
                f"(0-{len(logical_files) - 1})."
            )
        logical_file = logical_files[logical_file_index]
        frames = list(getattr(logical_file, "frames", []) or [])
        if not frames:
            raise AcousticStoreError("This logical file holds no frames.")

        described = []
        for frame in frames:
            name = _frame_name(frame)
            channels = _waveform_channels(frame)
            depth_channel = str(getattr(frame, "index", "") or "")
            described.append({
                "name": name,
                "description": getattr(frame, "description", None),
                "index_type": getattr(frame, "index_type", None),
                "index_channel": depth_channel,
                "depth_indexed": getattr(frame, "index_type", None) in _DEPTH_INDEX_TYPES,
                "index_min": _as_float(getattr(frame, "index_min", None)),
                "index_max": _as_float(getattr(frame, "index_max", None)),
                "channel_count": len(getattr(frame, "channels", []) or []),
                "waveform_channels": channels,
                "channels": [
                    {
                        "name": str(getattr(c, "name", "") or ""),
                        "unit": str(getattr(c, "units", "") or ""),
                        "dimension": _channel_shape(c),
                        "tool": _tool_name(c),
                    }
                    for c in (getattr(frame, "channels", []) or [])
                ],
            })

        selected = _choose_frame(described, frame_name)
        waveform = _choose_waveform(selected, None)
        geometry = _waveform_geometry(waveform)
        return {
            "file_type": "dlis",
            "file_name": os.path.basename(full_path),
            "file_size": os.path.getsize(full_path),
            "logical_file_index": logical_file_index,
            "logical_file_count": len(logical_files),
            "frames": described,
            "tools": _describe_tools(logical_file),
            "suggested_frame": selected["name"],
            "suggested_depth_channel": selected["index_channel"] or DEFAULT_DEPTH_CHANNEL,
            "suggested_waveform_channel": waveform["name"] if waveform else None,
            "suggested_geometry": geometry,
            "well_name": _well_name(logical_file, full_path),
        }


def _as_float(value: Any) -> float | None:
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _tool_name(channel: Any) -> str | None:
    try:
        source = getattr(channel, "source", None)
        if source is None:
            return None
        name = getattr(source, "name", None) or getattr(source, "generic_name", None)
        text = str(name or "").strip()
        return text or None
    except Exception:
        return None


def _well_name(logical_file: Any, full_path: str) -> str:
    for origin in getattr(logical_file, "origins", []) or []:
        name = getattr(origin, "well_name", None)
        if name:
            return str(name)
    header = getattr(logical_file, "fileheader", None)
    header_id = getattr(header, "id", None) if header else None
    if header_id:
        return str(header_id)
    return os.path.splitext(os.path.basename(full_path))[0] or "Unknown"


def _choose_frame(frames: list[dict[str, Any]], frame_name: str | None) -> dict[str, Any]:
    if frame_name:
        for frame in frames:
            if frame["name"] == frame_name:
                return frame
        available = ", ".join(frame["name"] for frame in frames)
        raise AcousticStoreError(
            f"Frame '{frame_name}' was not found. Available frames: {available}."
        )
    for frame in frames:
        if frame["depth_indexed"] and frame["waveform_channels"]:
            return frame
    for frame in frames:
        if frame["depth_indexed"]:
            return frame
    return frames[0]


def _choose_waveform(
    frame: dict[str, Any], channel: str | None
) -> dict[str, Any] | None:
    channels = [c for c in frame["waveform_channels"] if c["loadable"]]
    if channel:
        for item in channels:
            if item["name"].lower() == channel.lower():
                return item
        available = ", ".join(c["name"] for c in channels) or "none"
        raise AcousticStoreError(
            f"Channel '{channel}' is not a loadable waveform channel in frame "
            f"'{frame['name']}'. Available: {available}."
        )
    for item in channels:
        if item["name"].upper() == DEFAULT_WAVEFORM_CHANNEL:
            return item
    for item in channels:
        if item["name"].upper().endswith("_MONO"):
            return item
    return channels[0] if channels else None


def _waveform_geometry(channel: dict[str, Any] | None) -> dict[str, Any] | None:
    if channel is None:
        return None
    dims = [d for d in channel["dimension"] if d != 1]
    if len(dims) < 2:
        return None
    return {
        "n_receivers": int(dims[-2]),
        "n_samples": int(dims[-1]),
        "leading_dims": [int(d) for d in dims[:-2]],
    }


# --------------------------------------------------------------------------
# Acoustic capability
# --------------------------------------------------------------------------

#: Channels the monopole STC kernel can consume, best first. The far-monopole
#: WFA3_MONO is the reference 13 x 512 array, but any 13-receiver monopole
#: recording passes the geometry gate (sample count and interval come from the
#: manifest, not from a hardcoded 512).
PREFERRED_MONOPOLE = ("WFA3_MONO",)

#: Tool names/descriptions that identify an acoustic tool family. The DLIS
#: tool block is advisory: files that omit it still format when their channel
#: geometry is the SonicScanner array, and files that name a different tool are
#: rejected even if some waveform array happens to be present.
SONIC_TOOL_TOKENS: tuple[tuple[str, str], ...] = (
    ("sonicscanner", "SonicScanner"),
    ("multimode array sonic", "SonicScanner"),
    ("maxs", "SonicScanner"),
    ("mapc", "SonicScanner"),
    ("edtc", "SonicScanner"),
    ("dipole shear imager", "DSI"),
    ("dsi", "DSI"),
    ("xmac", "XMAC"),
)

SUPPORTED_FAMILY = "SonicScanner"


def acoustic_capability(
    inspection: dict[str, Any], channel: str | None = None
) -> dict[str, Any]:
    """Report what a DLIS inspection can feed the monopole STC kernel.

    Two independent signals decide this, in the order the product cares about:
    the tool named in the file, then the waveform arrays actually present. Tool
    metadata wins when it names another family (the processing geometry differs);
    a missing tool block falls back to the channel inventory, which is what
    makes vendor exports without a tool table usable.
    """
    tools = [tool for tool in inspection.get("tools") or [] if isinstance(tool, dict)]
    family, tool = _detect_tool_family(tools)
    frames = inspection.get("frames") or []
    frame = next(
        (item for item in frames if item.get("name") == inspection.get("suggested_frame")),
        None,
    )
    channels = [
        item for item in (frame or {}).get("waveform_channels") or [] if item.get("loadable")
    ]
    result: dict[str, Any] = {
        "supported": False,
        "reason": None,
        "family": family,
        "tool": tool,
        "tools": tools,
        "frame": frame.get("name") if frame else None,
        "channel": None,
        "geometry": None,
        "waveform_channels": channels,
    }
    if frame is None:
        result["reason"] = "No frame with a depth index and waveform channels was found."
        return result

    selected = _pick_waveform(channel, channels)
    if selected is None:
        if channel:
            result["reason"] = (
                f"Channel '{channel}' is not a waveform channel in frame "
                f"'{frame['name']}'. Available: {_channel_names(channels)}."
            )
        else:
            result["reason"] = (
                f"Frame '{frame['name']}' carries no waveform arrays (WFA*/DWF*)."
            )
        return result

    result["channel"] = selected["name"]
    result["geometry"] = _waveform_geometry(selected)

    if family not in (None, SUPPORTED_FAMILY):
        result["reason"] = (
            f"The file was acquired with the {family} tool ({_tool_label(tool)}). "
            f"The formatter supports the {SUPPORTED_FAMILY} (MAXS/MAPC) monopole array."
        )
        return result

    name = selected["name"].upper()
    if "_DII" in name or "_DIO" in name:
        result["reason"] = (
            f"Frame '{frame['name']}' only offers dipole waveforms "
            f"('{selected['name']}'). Monopole STC needs the far-monopole "
            f"WFA3_MONO array."
        )
        return result

    geometry = result["geometry"]
    if (
        geometry is None
        or "n_receivers" not in geometry
        or "n_samples" not in geometry
        or geometry["n_receivers"] != 13
        or int(geometry["n_samples"]) < 16
        or geometry["leading_dims"]
    ):
        found = (
            "not a two-dimensional trace array"
            if geometry is None
            else f"{geometry['n_receivers']} receivers x {geometry['n_samples']} samples"
        )
        result["reason"] = (
            f"Channel '{selected['name']}' is {found}; the {SUPPORTED_FAMILY} STC "
            f"kernel needs 13 receivers and at least 16 samples per trace "
            f"(the reference WFA3_MONO array is 13 x 512)."
        )
        return result

    # The kernel's timing (FIR band, coherence window, head-wave band, τ) is
    # computed from the configured sample interval. When the file declares a
    # different waveform step, say so loudly instead of returning numbers that
    # are silently wrong by the mismatch factor.
    declared_step = selected.get("waveform_step_us")
    if declared_step is not None and abs(float(declared_step) - DEFAULT_DT_US) > 1e-6:
        result["dt_note"] = (
            f"Channel '{selected['name']}' declares a {float(declared_step):g} µs "
            f"waveform step; the STC sample interval is configured at "
            f"{DEFAULT_DT_US:g} µs. Set sampleIntervalUs to match before "
            f"trusting any time-derived value."
        )

    result["supported"] = True
    return result


def _pick_waveform(
    requested: str | None, channels: list[dict[str, Any]]
) -> dict[str, Any] | None:
    by_name = {item["name"].upper(): item for item in channels}
    if requested:
        return by_name.get(requested.strip().upper())
    for name in PREFERRED_MONOPOLE:
        if name in by_name:
            return by_name[name]
    mono = next((item for item in channels if item["name"].upper().endswith("_MONO")), None)
    return mono or (channels[0] if channels else None)


def _detect_tool_family(
    tools: list[dict[str, Any]],
) -> tuple[str | None, dict[str, Any] | None]:
    for tool in tools:
        text = " ".join(
            str(tool.get(key) or "")
            for key in ("name", "description", "trademark_name", "generic_name")
        ).lower()
        for token, family in SONIC_TOOL_TOKENS:
            if _mentions(text, token):
                return family, tool
    return None, None


def _mentions(text: str, token: str) -> bool:
    if " " in token:
        return token in text
    return re.search(rf"(?<![a-z0-9]){re.escape(token)}(?![a-z0-9])", text) is not None


def _describe_tools(logical_file: Any) -> list[dict[str, str]]:
    out = []
    for tool in getattr(logical_file, "tools", []) or []:
        out.append({
            "name": str(getattr(tool, "name", "") or ""),
            "description": str(getattr(tool, "description", "") or ""),
            "trademark_name": str(getattr(tool, "trademark_name", "") or ""),
            "generic_name": str(getattr(tool, "generic_name", "") or ""),
        })
    return out


def _tool_label(tool: dict[str, Any] | None) -> str:
    if not tool:
        return "no tool metadata"
    for key in ("description", "trademark_name", "name"):
        value = str(tool.get(key) or "").strip()
        if value:
            return value
    return "no tool metadata"


def _channel_names(channels: list[dict[str, Any]]) -> str:
    return ", ".join(item["name"] for item in channels) or "none"


# --------------------------------------------------------------------------
# Depth scaling
# --------------------------------------------------------------------------


def depth_factors_from_units(units: str) -> tuple[list[float], str]:
    """Multipliers, in application order, converting index units to metres.

    Returns a *list* rather than one combined scale on purpose: ``'0.1 in'``
    must be applied as ``x * 0.1 * 0.0254``, not ``x * 0.00254``. The two differ
    in the last bit for most inputs, and the reference store was built with the
    two-step form. Unknown units fall back to the SonicScanner convention.
    """
    text = str(units or "").strip().lower()
    if not text:
        return [0.1, 0.0254], "0.1 in"
    tokens = text.split()
    if len(tokens) == 2:
        try:
            factor = float(tokens[0])
        except ValueError:
            factor = None
        if factor is not None and tokens[1] in DEPTH_UNIT_TO_M:
            return [factor, DEPTH_UNIT_TO_M[tokens[1]]], text
    if len(tokens) == 1 and tokens[0] in DEPTH_UNIT_TO_M:
        return [DEPTH_UNIT_TO_M[tokens[0]]], text
    return [0.1, 0.0254], text


def _apply_factors(values: np.ndarray, factors: list[float]) -> np.ndarray:
    """Multiply in sequence, preserving the reference's operation order."""
    out = np.asarray(values, dtype=np.float64)
    for factor in factors:
        out = out * factor
    return out


def default_sp_m(n_receivers: int) -> np.ndarray:
    """Source-to-receiver offsets for an array of ``n_receivers``.

    The 13-receiver SonicScanner table is used verbatim: the constants carry
    vendor rounding, and reproducing the reference geometry bit-for-bit matters
    because the STC shift plan is derived from these numbers.
    """
    if n_receivers == SONICSCANNER_SP_M.size:
        return SONICSCANNER_SP_M.copy()
    pitch = 0.1524  # the SonicScanner receiver spacing, metres
    deepest = float(SONICSCANNER_SP_M[-1])
    return deepest + pitch * np.arange(n_receivers - 1, -1, -1, dtype=float)


# --------------------------------------------------------------------------
# Extraction
# --------------------------------------------------------------------------


def _squeeze_waveform(raw: np.ndarray) -> np.ndarray:
    values = np.asarray(raw)
    # Drop the DLIS singleton dimensions after the depth axis ([n,1,13,512]).
    axes = tuple(i for i, size in enumerate(values.shape) if size == 1 and i > 0)
    if axes:
        values = np.squeeze(values, axis=axes)
    if values.ndim != 3:
        raise AcousticStoreError(
            f"Waveform channel has shape {values.shape}; expected "
            f"(levels, receivers, samples) after removing singleton axes."
        )
    return values


def _mask_vendor(values: np.ndarray, n_levels: int) -> np.ndarray:
    arr = np.asarray(values).reshape(n_levels).astype(np.float32)
    arr[arr <= 0] = np.nan
    return arr


def _manifest_matches_request(
    manifest: dict[str, Any] | None,
    *,
    frame: str,
    waveform_channel: str,
    depth_channel: str | None,
    dt_us: float,
    ref_receiver: int,
) -> bool:
    """Whether a cached extraction used the parameters this call asks for.

    The source fingerprint alone is not enough: the cache holds exactly one
    frame/channel and the STC geometry reads ``dt_us`` and ``ref_receiver``
    from the manifest, so a config change must re-extract instead of silently
    serving the previous choice.
    """
    if not manifest:
        return False
    if str(manifest.get("frame")) != str(frame):
        return False
    if str(manifest.get("waveform_channel")) != str(waveform_channel):
        return False
    if depth_channel and str(manifest.get("depth_channel")) != str(depth_channel):
        return False
    try:
        if float(manifest.get("dt_us")) != float(dt_us):
            return False
    except (TypeError, ValueError):
        return False
    stored_ref = manifest.get("ref_receiver")
    if stored_ref is not None and int(stored_ref) != int(ref_receiver):
        return False
    return True


def ensure_cache(
    source_path: str,
    directory: str,
    *,
    frame: str = DEFAULT_FRAME,
    waveform_channel: str = DEFAULT_WAVEFORM_CHANNEL,
    depth_channel: str | None = None,
    logical_file_index: int = 0,
    dt_us: float = DEFAULT_DT_US,
    ref_receiver: int = DEFAULT_REF_RECEIVER,
    source_sha256: str | None = None,
    force: bool = False,
    progress: Progress | None = None,
) -> dict[str, Any]:
    """Build (or reuse) the waveform cache and return its manifest."""
    if not os.path.isfile(source_path):
        raise AcousticStoreError(f"DLIS file not found: {source_path}")

    requested = {
        "frame": frame,
        "waveform_channel": waveform_channel,
        "depth_channel": depth_channel,
        "dt_us": dt_us,
        "ref_receiver": ref_receiver,
    }
    if not force and cache_is_current(directory, source_path):
        manifest = read_manifest(directory)
        if _manifest_matches_request(manifest, **requested):
            return manifest
    if not force and _verify_or_rebuild(directory, source_path):
        manifest = read_manifest(directory)
        if _manifest_matches_request(manifest, **requested):
            return manifest

    return _extract(
        source_path,
        directory,
        frame=frame,
        waveform_channel=waveform_channel,
        depth_channel=depth_channel,
        logical_file_index=logical_file_index,
        dt_us=dt_us,
        ref_receiver=ref_receiver,
        source_sha256=source_sha256,
        progress=progress,
    )


def _extract(
    source_path: str,
    directory: str,
    *,
    frame: str,
    waveform_channel: str,
    depth_channel: str | None,
    logical_file_index: int,
    dt_us: float,
    ref_receiver: int,
    source_sha256: str | None,
    progress: Progress | None,
) -> dict[str, Any]:
    dlis_mod = _require_dlisio()
    started = datetime.now(timezone.utc)
    os.makedirs(directory, exist_ok=True)

    def report(fraction: float, message: str) -> None:
        if progress is not None:
            progress(max(0.0, min(1.0, fraction)), message)

    report(0.01, "Opening the DLIS file")
    try:
        context = dlis_mod.load(source_path)
    except Exception as exc:
        raise AcousticStoreError(
            f"Could not read DLIS file '{os.path.basename(source_path)}': {exc}"
        ) from exc

    with context as physical_file:
        logical_files = list(physical_file)
        if not logical_files:
            raise AcousticStoreError("No logical files were found in this DLIS file.")
        if not 0 <= logical_file_index < len(logical_files):
            raise AcousticStoreError(
                f"Logical file {logical_file_index} is out of range "
                f"(0-{len(logical_files) - 1})."
            )
        logical_file = logical_files[logical_file_index]
        frames = list(getattr(logical_file, "frames", []) or [])
        names = [_frame_name(item) for item in frames]
        if frame not in names:
            raise AcousticStoreError(
                f"Frame '{frame}' was not found. Available frames: "
                f"{', '.join(names) or 'none'}."
            )
        chosen = frames[names.index(frame)]
        channel_names = [str(getattr(c, "name", "") or "") for c in chosen.channels]

        depth_name = depth_channel or str(getattr(chosen, "index", "") or "")
        if not depth_name or depth_name == "FRAMENO":
            raise AcousticStoreError(
                f"Frame '{frame}' has no depth index channel. Pick a depth-indexed frame."
            )
        if depth_name not in channel_names:
            candidates = [n for n in channel_names if "DEP" in n.upper()]
            raise AcousticStoreError(
                f"Depth channel '{depth_name}' is not in frame '{frame}'. "
                f"Depth-like channels present: {', '.join(candidates) or 'none'}."
            )
        if waveform_channel not in channel_names:
            candidates = [
                n for n in channel_names if n.upper().startswith(_WAVEFORM_PREFIXES)
            ]
            raise AcousticStoreError(
                f"Waveform channel '{waveform_channel}' is not in frame '{frame}'. "
                f"Waveform channels present: {', '.join(candidates) or 'none'}."
            )

        depth_unit = ""
        waveform_channel_object = None
        for channel in chosen.channels:
            name = str(getattr(channel, "name", "") or "")
            if name == depth_name:
                depth_unit = str(getattr(channel, "units", "") or "")
            if name == waveform_channel:
                waveform_channel_object = channel
        depth_factors, depth_unit_text = depth_factors_from_units(depth_unit)

        report(0.05, "Reading every channel in a single pass")
        try:
            table = chosen.curves()
        except Exception as exc:
            raise AcousticStoreError(
                f"Could not read frame '{frame}': {exc}"
            ) from exc

        report(0.55, "Sorting by depth")
        field_names = set(table.dtype.names or ())
        if depth_name not in field_names:
            raise AcousticStoreError(
                f"Depth channel '{depth_name}' has no data in frame '{frame}'."
            )
        raw_depth = np.asarray(table[depth_name]).ravel()
        if raw_depth.dtype.kind not in "iuf":
            raise AcousticStoreError(
                f"Depth channel '{depth_name}' is not numeric. Depth-indexed frames only."
            )
        order = np.argsort(raw_depth.astype(np.float64), kind="stable")
        depth_m = np.ascontiguousarray(
            _apply_factors(raw_depth[order], depth_factors)
        )

        if waveform_channel not in field_names:
            raise AcousticStoreError(
                f"Waveform channel '{waveform_channel}' has no data in frame '{frame}'."
            )
        try:
            waveforms = _squeeze_waveform(table[waveform_channel])
        except AcousticStoreError as exc:
            if "expected (levels" in str(exc):
                raise AcousticStoreError(
                    f"Waveform channel '{waveform_channel}' has shape "
                    f"{np.asarray(table[waveform_channel]).shape} — expected a "
                    f"[levels, receivers, samples] array."
                ) from exc
            raise
        waveforms = np.ascontiguousarray(waveforms[order])
        n_levels, n_receivers, n_samples = waveforms.shape

        vendor_arrays: dict[str, np.ndarray] = {}
        vendor_names: dict[str, str] = {}
        for mnemonic in VENDOR_CURVES:
            if mnemonic not in field_names:
                continue
            try:
                values = _mask_vendor(table[mnemonic], n_levels)
            except (TypeError, ValueError):
                continue
            vendor_arrays[mnemonic.lower()] = np.ascontiguousarray(values[order])
            vendor_names[mnemonic] = mnemonic.lower()

    report(0.7, "Fingerprinting the source")
    if source_sha256:
        sha = str(source_sha256)
    else:
        sha = file_sha256(source_path)

    report(0.8, "Writing the waveform cache")
    _atomic_save_npy(os.path.join(directory, "waveforms.npy"), waveforms)
    _atomic_save_npy(os.path.join(directory, "depth_m.npy"), depth_m)
    for name, values in vendor_arrays.items():
        _atomic_save_npy(os.path.join(directory, f"{name}.npy"), values)

    declared_start = _channel_us_attribute(waveform_channel_object, ("start",))
    declared_step = _channel_us_attribute(
        waveform_channel_object, ("step", "sample", "period")
    )
    dt_note = None
    if declared_step is not None and abs(float(declared_step) - float(dt_us)) > 1e-6:
        # Advisory only: the sample interval is the configured one, but a file
        # that declares a different step must be visible in the manifest.
        dt_note = (
            f"Channel '{waveform_channel}' declares a {float(declared_step):g} µs "
            f"waveform step; the stored sample interval is {float(dt_us):g} µs."
        )

    sp_m = default_sp_m(n_receivers)
    manifest: dict[str, Any] = {
        "schema_version": SCHEMA_VERSION,
        "extractor_version": EXTRACTOR_VERSION,
        "source": {
            "path": os.path.abspath(source_path),
            "file_name": os.path.basename(source_path),
            **_stat_fingerprint(source_path),
            "sha256": sha,
        },
        "frame": frame,
        "waveform_channel": waveform_channel,
        "depth_channel": depth_name,
        "depth_unit": depth_unit_text,
        "depth_scale_m": float(np.prod(depth_factors)),
        "depth_factors": [float(v) for v in depth_factors],
        "n_levels": int(n_levels),
        "n_receivers": int(n_receivers),
        "n_samples": int(n_samples),
        "waveform_dtype": str(waveforms.dtype),
        "dt_us": float(dt_us),
        "ref_receiver": int(ref_receiver),
        "waveform_start_us_declared": (
            None if declared_start is None else float(declared_start)
        ),
        "waveform_step_us_declared": (
            None if declared_step is None else float(declared_step)
        ),
        "dt_note": dt_note,
        "sp_m": [float(v) for v in sp_m],
        "tr_spacing_m": [float(v) for v in sp_m],
        "vendor_channels": vendor_names,
        "depth_min_m": float(depth_m[0]) if n_levels else None,
        "depth_max_m": float(depth_m[-1]) if n_levels else None,
        "created_utc": started.isoformat(timespec="seconds"),
        "extract_seconds": round(
            (datetime.now(timezone.utc) - started).total_seconds(), 2
        ),
    }
    _write_manifest(directory, manifest)
    report(1.0, "Waveform cache ready")
    return manifest


def clear_cache(directory: str) -> None:
    """Remove cached arrays and the manifest (leaves the directory itself)."""
    for name in os.listdir(directory) if os.path.isdir(directory) else []:
        if name.endswith((".npy", ".json", ".tmp")):
            try:
                os.unlink(os.path.join(directory, name))
            except OSError:
                pass


# --------------------------------------------------------------------------
# Loading
# --------------------------------------------------------------------------


@dataclass
class AcousticCache:
    """Memory-mapped handle to one waveform cache."""

    directory: str
    manifest: dict[str, Any]
    waveforms: np.ndarray
    depth_m: np.ndarray
    vendor: dict[str, np.ndarray] = field(default_factory=dict)

    @property
    def n_levels(self) -> int:
        return int(self.manifest["n_levels"])

    @property
    def n_receivers(self) -> int:
        return int(self.manifest["n_receivers"])

    @property
    def n_samples(self) -> int:
        return int(self.manifest["n_samples"])

    @property
    def dt_us(self) -> float:
        return float(self.manifest["dt_us"])

    @property
    def sp_m(self) -> np.ndarray:
        return np.asarray(self.manifest["sp_m"], dtype=float)

    @property
    def ref_receiver(self) -> int:
        return int(self.manifest["ref_receiver"])

    @property
    def depth_range(self) -> tuple[float, float]:
        if self.depth_m.size == 0:
            return (0.0, 0.0)
        return (float(self.depth_m[0]), float(self.depth_m[-1]))

    def geometry(self):
        """An :class:`AcousticGeometry` matching this cache."""
        from petrophysics.acoustic.params import AcousticGeometry

        return AcousticGeometry(
            sp_m=self.sp_m,
            dt_us=self.dt_us,
            n_samples=self.n_samples,
            ref_receiver=self.ref_receiver,
        )

    def gather(self, depth_index: int) -> np.ndarray:
        """One raw (n_receivers, n_samples) gather."""
        return np.asarray(self.waveforms[depth_index])

    def slab(self, start: int, stop: int) -> np.ndarray:
        """Raw waveforms for a depth index range, loaded (not a view)."""
        return np.array(self.waveforms[start:stop], dtype=self.waveforms.dtype)

    def depth_indices(self, depth_min: float | None, depth_max: float | None) -> tuple[int, int]:
        """Half-open index range covering a depth window."""
        if depth_min is None and depth_max is None:
            return 0, self.n_levels
        lo = 0 if depth_min is None else int(
            np.searchsorted(self.depth_m, float(depth_min), side="left")
        )
        hi = self.n_levels if depth_max is None else int(
            np.searchsorted(self.depth_m, float(depth_max), side="right")
        )
        lo = max(0, min(lo, self.n_levels))
        hi = max(lo, min(hi, self.n_levels))
        return lo, hi

    def close(self) -> None:
        # np.memmap releases the file handle when the object is collected; the
        # explicit attribute drop keeps the intent visible for callers.
        self.waveforms = np.empty((0, 0, 0), dtype=np.int16)
        self.depth_m = np.empty(0, dtype=np.float64)
        self.vendor = {}


def load_cache(directory: str) -> AcousticCache:
    """Open a cache for reading. Raises a user-facing error when incomplete."""
    manifest = read_manifest(directory)
    if manifest is None:
        raise AcousticStoreError(
            f"No acoustic cache was found in {directory}. Extract the DLIS first."
        )
    waveforms_path = os.path.join(directory, "waveforms.npy")
    depth_path = os.path.join(directory, "depth_m.npy")
    if not os.path.isfile(waveforms_path) or not os.path.isfile(depth_path):
        raise AcousticStoreError(
            "The acoustic cache is incomplete (waveforms or depth are missing). "
            "Extract the DLIS again."
        )
    waveforms = np.load(waveforms_path, mmap_mode="r")
    depth_m = np.load(depth_path, mmap_mode="r")
    if waveforms.ndim != 3:
        raise AcousticStoreError(
            f"Cached waveforms have shape {waveforms.shape}; expected 3 dimensions."
        )
    if depth_m.shape[0] != waveforms.shape[0]:
        raise AcousticStoreError(
            "The acoustic cache is inconsistent: depth and waveform level counts differ."
        )
    vendor: dict[str, np.ndarray] = {}
    for name in (manifest.get("vendor_channels") or {}).values():
        path = os.path.join(directory, f"{name}.npy")
        if os.path.isfile(path):
            vendor[name] = np.load(path, mmap_mode="r")
    return AcousticCache(
        directory=directory,
        manifest=manifest,
        waveforms=waveforms,
        depth_m=depth_m,
        vendor=vendor,
    )
