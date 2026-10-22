"""DLIS parsing via dlisio — logical files, frames, channels.

One file may hold several logical files (D-028: every logical file is
listed so the caller can choose). Within a logical file the caller picks
one frame; its channels load as curves with the index channel as depths.

Multi-sample channels (waveforms: depth-indexed arrays of traces) cannot
be depth curves, but they are the raw input of the Sonic Processing Lab,
so commit-mode results carry them under ``waveforms`` for compact database
persistence; previews describe their geometry only.
"""
from __future__ import annotations

import os
from typing import Any

import numpy as np

PREVIEW_ROWS = 500

DEPTH_INDEX_TYPES = frozenset({
    "BOREHOLE-DEPTH", "VERTICAL-DEPTH", "MEASURED-DEPTH",
    "BOREHOLE-TIME", "VERTICAL-TIME",
})


def _require_dlisio() -> Any:
    try:
        from dlisio import dlis as dlis_mod
    except ImportError as exc:
        raise RuntimeError(
            "DLIS support needs the 'dlisio' package. "
            "Install it with: pip install dlisio"
        ) from exc
    return dlis_mod


def _frame_name(frame: Any) -> str:
    fingerprint = getattr(frame, "fingerprint", "") or ""
    if "-I." in fingerprint:
        tail = fingerprint.split("-I.", 1)[1]
        return tail.split("-O.", 1)[0]
    text = repr(frame)
    if text.startswith("Frame(") and text.endswith(")"):
        return text[len("Frame("):-1]
    return text or "FRAME"


def _describe_logical_file(logical_file: Any, index: int) -> dict[str, Any]:
    header = getattr(logical_file, "fileheader", None)
    frames = []
    for frame in getattr(logical_file, "frames", []) or []:
        channels = getattr(frame, "channels", []) or []
        frames.append({
            "name": _frame_name(frame),
            "description": getattr(frame, "description", None),
            "index_type": getattr(frame, "index_type", None),
            "index_channel": getattr(frame, "index", None),
            "channels": [ch.name for ch in channels],
            "row_count": _frame_row_count(frame),
        })
    return {
        "index": index,
        "id": getattr(header, "id", None),
        "frames": frames,
    }


def _frame_row_count(frame: Any) -> int | None:
    try:
        index_min = frame.index_min
        index_max = frame.index_max
        if index_min is None or index_max is None:
            return None
        values = np.asarray(frame.curves()[frame.index], dtype=float)
    except Exception:
        return None
    finite = values[np.isfinite(values)]
    return int(finite.size) if finite.size else 0


def _well_name(logical_file: Any, full_path: str) -> str:
    for origin in getattr(logical_file, "origins", []) or []:
        name = getattr(origin, "well_name", None)
        if name:
            return str(name)
    header = getattr(logical_file, "fileheader", None)
    header_id = getattr(header, "id", None) if header else None
    if header_id:
        return str(header_id)
    stem = os.path.splitext(os.path.basename(full_path))[0]
    return stem.strip() or "Unknown"


def _well_metadata(logical_file: Any, full_path: str, depths: np.ndarray) -> dict[str, Any]:
    origin = next(iter(getattr(logical_file, "origins", []) or []), None)
    meta: dict[str, Any] = {
        "WELL": _well_name(logical_file, full_path),
        "UWI": str(getattr(origin, "well_id", "") or "") if origin else "",
        "COMP": str(getattr(origin, "company", "") or "") if origin else "",
        "FLD": str(getattr(origin, "field_name", "") or "") if origin else "",
        "CTRY": "",
        "NULL": None,
    }
    if depths.size:
        step = float(np.median(np.diff(depths))) if depths.size > 1 else 0.0
        meta.update({
            "STRT": float(depths[0]),
            "STOP": float(depths[-1]),
            "STEP": step,
            "STRT_UNIT": "",
        })
    else:
        meta.update({"STRT": 0.0, "STOP": 0.0, "STEP": 0.0, "STRT_UNIT": ""})
    return meta


def _select_frame(logical_file: Any, frame_name: str | None) -> Any:
    frames = list(getattr(logical_file, "frames", []) or [])
    if not frames:
        raise RuntimeError("This logical file holds no frames, so there is nothing to load.")
    if frame_name:
        for frame in frames:
            if _frame_name(frame) == frame_name:
                return frame
        available = ", ".join(_frame_name(frame) for frame in frames)
        raise RuntimeError(
            f"Frame '{frame_name}' was not found. Available frames: {available}."
        )
    for frame in frames:
        if getattr(frame, "index_type", None) in DEPTH_INDEX_TYPES:
            return frame
    return frames[0]


def _channel_values(field_values: np.ndarray) -> np.ndarray | None:
    """Scalar float values, or None for multi-sample channels.

    Multi-sample channels are not depth curves; the caller routes them to
    waveform storage instead (see :func:`_waveform_info`).
    """
    values = np.asarray(field_values)
    if values.ndim == 0:
        return None
    if values.ndim > 1:
        if values.shape[1:] == (1,):
            values = values.reshape(values.shape[0])
        else:
            return None
    try:
        return values.astype(float)
    except (TypeError, ValueError):
        return None


def _channel_dimension(channel: Any) -> list[int]:
    """The DLIS-declared element dimension of a channel (e.g. [1, 13, 512])."""
    try:
        return [int(value) for value in (getattr(channel, "dimension", None) or [])]
    except (TypeError, ValueError):
        return []


def _waveform_info(
    channel: Any, raw: Any, preview_only: bool
) -> dict[str, Any] | None:
    """Describe one multi-sample (waveform) channel, None when it is not one.

    A waveform channel is a depth-indexed array of traces — SonicScanner
    ``WFA3_MONO`` is ``[levels, 1, 13, 512]`` — so each log level carries a
    whole gather instead of a scalar. Commit mode includes the depth-sorted
    array under ``values`` for compact persistence; previews carry geometry
    only so the analyze payload stays small.
    """
    if raw is None:
        return None
    values = np.asarray(raw)
    if values.ndim == 0 or values.dtype.kind not in "iuf":
        return None
    # Drop singleton axes after the depth axis: [n, 1, 13, 512] -> [n, 13, 512].
    singletons = tuple(
        pos for pos, size in enumerate(values.shape) if size == 1 and pos > 0
    )
    if singletons:
        values = np.squeeze(values, axis=singletons)
    if values.ndim < 2:
        return None
    info: dict[str, Any] = {
        "mnemonic_original": str(channel.name),
        "mnemonic_standard": str(channel.name),
        "unit_original": str(getattr(channel, "units", "") or ""),
        "description": str(getattr(channel, "long_name", "") or ""),
        "dimension": _channel_dimension(channel),
        "shape": [int(size) for size in values.shape],
        "dtype": str(values.dtype),
        "n_levels": int(values.shape[0]),
    }
    if not preview_only:
        info["values"] = values
    return info


def _skip_reason(raw: Any) -> str:
    """Plain-English reason a channel could be neither a curve nor a waveform."""
    if raw is None:
        return "channel has no data in this frame"
    values = np.asarray(raw)
    if values.dtype.kind not in "iuf":
        return "not a numeric channel"
    return "constant channel (one value for the whole frame)"


def _header_number(value: Any) -> float | None:
    """Best-effort float for header metadata; None when absent or non-numeric."""
    try:
        return float(value)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return None


def _channel_tool(channel: Any) -> str | None:
    """Name of the tool that acquired this channel, from the file itself.

    `Channel.source` is the DLIS TOOL object (e.g. ECO6, SYSTEM, MWD_10) —
    per-run acquisition evidence, unlike the mnemonic→tool dictionary used
    downstream as a fallback. Never raises: exotic files may lack it or
    carry broken tool links.
    """
    try:
        source = getattr(channel, "source", None)
        if source is None:
            return None
        name = getattr(source, "name", None) or getattr(source, "generic_name", None)
        text = str(name or "").strip()
        return text or None
    except Exception:
        return None


def _describe_frame_header(frame: Any) -> dict[str, Any]:
    """Frame structure without channel data: names, units, index span.

    index_min/index_max read one index array per frame — orders cheaper than
    the full frame read, and the only data touched in header mode.
    """
    channels = []
    for channel in getattr(frame, "channels", []) or []:
        channels.append({
            "name": str(getattr(channel, "name", "") or ""),
            "unit": str(getattr(channel, "units", "") or ""),
            "description": str(getattr(channel, "long_name", "") or ""),
            "tool": _channel_tool(channel),
        })
    index_channel = getattr(frame, "index", None)
    index_unit = ""
    for channel in getattr(frame, "channels", []) or []:
        if getattr(channel, "name", None) == index_channel:
            index_unit = str(getattr(channel, "units", "") or "")
            break
    return {
        "name": _frame_name(frame),
        "description": getattr(frame, "description", None),
        "index_type": getattr(frame, "index_type", None),
        "index_channel": index_channel,
        "depth_indexed": getattr(frame, "index_type", None) in DEPTH_INDEX_TYPES,
        "index_unit": index_unit,
        "index_min": _header_number(getattr(frame, "index_min", None)),
        "index_max": _header_number(getattr(frame, "index_max", None)),
        "channels": channels,
    }


def _describe_logical_file_header(logical_file: Any, index: int) -> dict[str, Any]:
    header = getattr(logical_file, "fileheader", None)
    return {
        "index": index,
        "id": getattr(header, "id", None),
        "frames": [
            _describe_frame_header(frame)
            for frame in getattr(logical_file, "frames", []) or []
        ],
    }


def _suggest_frame(described: dict[str, Any], frame_name: str | None) -> dict[str, Any]:
    """Default frame choice without data: named frame, else first depth-indexed."""
    frames = described.get("frames", []) or []
    if not frames:
        raise RuntimeError("This logical file holds no frames, so there is nothing to load.")
    if frame_name:
        for frame in frames:
            if frame.get("name") == frame_name:
                return frame
        available = ", ".join(frame.get("name", "?") for frame in frames)
        raise RuntimeError(
            f"Frame '{frame_name}' was not found. Available frames: {available}."
        )
    for frame in frames:
        if frame.get("depth_indexed"):
            return frame
    return frames[0]


def _header_well_metadata(
    logical_file: Any, full_path: str, frame: dict[str, Any],
) -> dict[str, Any]:
    origin = next(iter(getattr(logical_file, "origins", []) or []), None)
    return {
        "WELL": _well_name(logical_file, full_path),
        "UWI": str(getattr(origin, "well_id", "") or "") if origin else "",
        "COMP": str(getattr(origin, "company", "") or "") if origin else "",
        "FLD": str(getattr(origin, "field_name", "") or "") if origin else "",
        "CTRY": "",
        "STRT": frame.get("index_min") if frame.get("index_min") is not None else 0.0,
        "STOP": frame.get("index_max") if frame.get("index_max") is not None else 0.0,
        "STEP": None,
        "STRT_UNIT": frame.get("index_unit") or "",
        "NULL": None,
    }


def describe_dlis_file(
    full_path: str,
    logical_file_index: int = 0,
    frame_name: str | None = None,
) -> dict[str, Any]:
    """Header-only DLIS describe: logical files, frames, channels, well identity.

    Reads metadata objects plus one index array per frame — no channel bulk
    data, no statistics, no preview rows. For agent previews and frame
    picking; commit keeps full-parsing via parse_dlis_file.
    """
    dlis_mod = _require_dlisio()
    if not os.path.isfile(full_path):
        raise FileNotFoundError(f"DLIS file not found: {full_path}")
    try:
        context = dlis_mod.load(full_path)
    except Exception as exc:
        raise RuntimeError(
            f"Could not read DLIS file '{os.path.basename(full_path)}': {exc}"
        ) from exc
    # NOTE: every dlisio object below borrows the open physical file, so all
    # describe work must happen inside this block. Only plain python leaves it.
    with context as physical_file:
        logical_files = list(physical_file)
        if not logical_files:
            raise RuntimeError("No logical files were found in this DLIS file.")
        if logical_file_index < 0 or logical_file_index >= len(logical_files):
            raise RuntimeError(
                f"Logical file {logical_file_index} is out of range "
                f"(0-{len(logical_files) - 1})."
            )
        described = [
            _describe_logical_file_header(item, pos)
            for pos, item in enumerate(logical_files)
        ]
        logical_file = logical_files[logical_file_index]
        suggested = _suggest_frame(described[logical_file_index], frame_name)
        return {
            "file_type": "dlis",
            "logical_files": described,
            "suggested_logical_file": logical_file_index,
            "suggested_frame": suggested.get("name"),
            "well_metadata": _header_well_metadata(logical_file, full_path, suggested),
            "header_only": True,
            "warnings": [],
            "errors": [],
        }


def _read_frame_result(
    logical_file: Any,
    frame: Any,
    described: list[dict[str, Any]],
    logical_file_index: int,
    full_path: str,
    preview_only: bool,
) -> dict[str, Any]:
    """Read one selected frame into the shared LAS-compatible result shape."""
    index_mnemonic = getattr(frame, "index", None)
    frame_name = _frame_name(frame)
    if not index_mnemonic or index_mnemonic == "FRAMENO":
        available = ", ".join(info["name"] for info in described[logical_file_index]["frames"])
        raise RuntimeError(
            f"Frame '{frame_name}' has no depth index channel, so it cannot be "
            f"loaded as depth curves. Available frames: {available}."
        )
    try:
        table = frame.curves(strict=False)
    except Exception as exc:
        raise RuntimeError(f"Could not read frame '{frame_name}': {exc}") from exc
    fields = list(table.dtype.names or [])
    if index_mnemonic not in fields:
        raise RuntimeError(
            f"Index channel '{index_mnemonic}' has no data in frame '{frame_name}'."
        )
    channels = list(getattr(frame, "channels", []) or [])
    index_unit = ""
    for channel in channels:
        if getattr(channel, "name", None) == index_mnemonic:
            index_unit = str(getattr(channel, "units", "") or "")
            break
    field_by_position = {pos + 1: name for pos, name in enumerate(fields[1:])}
    index_dtype = np.asarray(table[index_mnemonic]).dtype
    if index_dtype.kind not in "iuf":
        raise RuntimeError(
            f"Index channel '{index_mnemonic}' in frame '{frame_name}' "
            f"is not a numeric depth index. Depth-indexed frames only."
        )
    depths = np.asarray(table[index_mnemonic], dtype=float).ravel()
    order = np.argsort(depths, kind="stable")
    depths = depths[order]

    curves_data: list[dict[str, Any]] = []
    waveforms: list[dict[str, Any]] = []
    skipped: list[dict[str, Any]] = []
    warnings: list[str] = []
    null_count = 0
    for pos, channel in enumerate(channels, start=1):
        field = field_by_position.get(pos, channel.name)
        raw = table[field][order] if field in fields else None
        values = _channel_values(raw)
        if values is None:
            waveform = _waveform_info(channel, raw, preview_only)
            if waveform is not None:
                waveforms.append(waveform)
            else:
                skipped.append({"mnemonic": channel.name, "reason": _skip_reason(raw)})
            continue
        finite = np.isfinite(values)
        null_count += int(np.sum(~finite))
        if np.any(finite):
            v_min = float(np.min(values[finite]))
            v_max = float(np.max(values[finite]))
            v_mean = float(np.mean(values[finite]))
        else:
            v_min, v_max, v_mean = 0.0, 0.0, 0.0
        flags = np.where(finite, 0, 3).astype(np.int32)
        curve_info: dict[str, Any] = {
            "mnemonic_original": str(channel.name),
            "mnemonic_standard": str(channel.name),
            "unit_original": str(getattr(channel, "units", "") or ""),
            "description": str(getattr(channel, "long_name", "") or ""),
            "data": {"min": v_min, "max": v_max, "mean": v_mean},
        }
        if preview_only:
            preview_len = min(PREVIEW_ROWS, len(values))
            curve_info["data"]["values"] = [
                float(v) if np.isfinite(v) else None for v in values[:preview_len]
            ]
            curve_info["data"]["quality_flags"] = [
                0 if np.isfinite(v) else 3 for v in values[:preview_len]
            ]
        else:
            curve_info["data"]["values"] = values
            curve_info["data"]["quality_flags"] = flags
        curves_data.append(curve_info)
    if skipped:
        names = ", ".join(item["mnemonic"] for item in skipped)
        warnings.append(
            f"Skipped channels that are neither depth curves nor waveforms: {names}."
        )
    return {
        "file_type": "dlis",
        "logical_files": described,
        "selected_logical_file": logical_file_index,
        "selected_frame": frame_name,
        "index_mnemonic": index_mnemonic,
        "index_unit": index_unit,
        "curves": curves_data,
        "waveforms": waveforms,
        "well_metadata": _well_metadata(logical_file, full_path, depths),
        "null_summary": {"declared_null_count": int(null_count)},
        "skipped_channels": skipped,
        "warnings": warnings,
        "errors": [],
        "primary_depths": depths[:PREVIEW_ROWS].tolist() if preview_only else depths,
    }


def iter_dlis_frames(
    full_path: str,
    *,
    logical_file_index: int | None = None,
    frame_name: str | None = None,
    preview_only: bool = False,
):
    """Yield every frame in a DLIS, opening the file only once.

    Each item is ``{"logical_file_index", "frame", "result"}`` for a frame
    that reads as depth curves, or ``{"logical_file_index", "frame", "error"}``
    when that frame cannot be loaded (no depth index, unreadable data). The
    caller decides whether an unloadable frame is fatal; the load-all path
    skips it and reports the plain-English reason.

    ``logical_file_index`` narrows the walk to one logical file (default:
    every logical file). ``frame_name`` narrows it to the first frame with
    that exact original name.
    """
    dlis_mod = _require_dlisio()
    if not os.path.isfile(full_path):
        raise FileNotFoundError(f"DLIS file not found: {full_path}")
    try:
        context = dlis_mod.load(full_path)
    except Exception as exc:
        raise RuntimeError(
            f"Could not read DLIS file '{os.path.basename(full_path)}': {exc}"
        ) from exc
    # NOTE: every dlisio object below borrows the open physical file, so all
    # describe/select/read work must happen inside this block. Only plain
    # python/numpy data leaves it.
    with context as physical_file:
        logical_files = list(physical_file)
        if not logical_files:
            raise RuntimeError("No logical files were found in this DLIS file.")
        if logical_file_index is not None and (
            logical_file_index < 0 or logical_file_index >= len(logical_files)
        ):
            raise RuntimeError(
                f"Logical file {logical_file_index} is out of range "
                f"(0-{len(logical_files) - 1})."
            )
        described = [
            _describe_logical_file(item, pos) for pos, item in enumerate(logical_files)
        ]
        indices = (
            [logical_file_index]
            if logical_file_index is not None
            else list(range(len(logical_files)))
        )

        if frame_name:
            selected = None
            for index in indices:
                for frame in getattr(logical_files[index], "frames", []) or []:
                    if _frame_name(frame) == frame_name:
                        selected = (index, frame)
                        break
                if selected is not None:
                    break
            if selected is None:
                available = ", ".join(
                    info["name"]
                    for index in indices
                    for info in described[index]["frames"]
                )
                raise RuntimeError(
                    f"Frame '{frame_name}' was not found. Available frames: {available}."
                )
            items = [selected]
        else:
            items = [
                (index, frame)
                for index in indices
                for frame in getattr(logical_files[index], "frames", []) or []
            ]

        for index, frame in items:
            name = _frame_name(frame)
            try:
                result = _read_frame_result(
                    logical_files[index],
                    frame,
                    described,
                    index,
                    full_path,
                    preview_only,
                )
            except RuntimeError as exc:
                yield {"logical_file_index": index, "frame": name, "error": str(exc)}
                continue
            yield {"logical_file_index": index, "frame": name, "result": result}


def parse_dlis_file(
    full_path: str,
    logical_file_index: int = 0,
    frame_name: str | None = None,
    preview_only: bool = False,
) -> dict[str, Any]:
    """Parse one DLIS frame into the shared LAS-compatible result shape."""
    dlis_mod = _require_dlisio()
    if not os.path.isfile(full_path):
        raise FileNotFoundError(f"DLIS file not found: {full_path}")
    try:
        context = dlis_mod.load(full_path)
    except Exception as exc:
        raise RuntimeError(
            f"Could not read DLIS file '{os.path.basename(full_path)}': {exc}"
        ) from exc
    # NOTE: every dlisio object below borrows the open physical file, so all
    # describe/select/read work must happen inside this block. Only plain
    # python/numpy data leaves it.
    with context as physical_file:
        logical_files = list(physical_file)
        if not logical_files:
            raise RuntimeError("No logical files were found in this DLIS file.")
        if logical_file_index < 0 or logical_file_index >= len(logical_files):
            raise RuntimeError(
                f"Logical file {logical_file_index} is out of range "
                f"(0-{len(logical_files) - 1})."
            )
        described = [_describe_logical_file(item, pos) for pos, item in enumerate(logical_files)]
        logical_file = logical_files[logical_file_index]
        frame = _select_frame(logical_file, frame_name)
        return _read_frame_result(
            logical_file, frame, described, logical_file_index, full_path, preview_only
        )
