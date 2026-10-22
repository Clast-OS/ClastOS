"""DLIS commit service — writes every loadable frame to the database."""
import json
import os
import uuid
from typing import Any

import numpy as np
from loaders.dlis_parser import iter_dlis_frames
from services.curve_family import resolve_family, valid_count
from services.commit_helpers import (
    bulk_insert_curves_data,
    create_well,
    find_existing_well,
    log_dlis_load,
)
from services.dataset_naming import get_unique_dataset_name
from services.depth_units import convert_depths, project_unit_system
from services.measurement_resolver import resolve_column
from services import waveform_store
from vault.vault import get_file_path
from database.project_service import cleanup_empty_curves


def commit_dlis(
    conn,
    project_path: str,
    vault_file_path: str,
    filename: str,
    user_id: str,
    project_id: str,
    logical_file_index: int | None = None,
    frame_name: str | None = None,
) -> dict[str, Any]:
    """Write every depth-indexed frame of a DLIS as its own dataset.

    Frames keep their original DLIS names (``60B``, ``10B``, ...), so the
    project browser shows what the file contains instead of one opaque
    ``Raw DLIS`` dataset. A named frame or logical file still narrows the
    load for callers that explicitly choose one.

    Multi-sample channels cannot be depth curves, so they load as compact
    waveform rows on the ``waveform_channels`` table — one row per channel,
    int16 raw counts (float32 for floating sources) plus project-unit and
    original depths — ready for the Sonic Processing Lab without the raw
    DLIS. Frames that cannot be represented at all (no depth index, no
    scalar curves, unreadable data) are skipped and returned in
    ``skipped_frames`` with a plain-English reason. The whole load fails only
    when nothing can be written.
    """
    full_path = get_file_path(project_path, vault_file_path)
    file_rec = conn.execute(
        "SELECT file_id FROM vault_files WHERE file_path = ?", [vault_file_path]
    ).fetchone()
    file_id = file_rec[0] if file_rec else None

    well_cache: dict[str, str] = {}
    well_names: dict[str, str] = {}
    wells_created = 0
    datasets: list[dict[str, Any]] = []
    skipped_frames: list[dict[str, Any]] = []
    total_curves = 0
    total_rows = 0
    total_waveforms = 0
    first_depth_info: dict[str, Any] | None = None

    for item in iter_dlis_frames(
        full_path,
        logical_file_index=logical_file_index,
        frame_name=frame_name,
    ):
        frame_label = item["frame"]
        if "error" in item:
            # An explicitly requested frame must load, not silently disappear.
            if frame_name:
                raise RuntimeError(item["error"])
            skipped_frames.append({
                "frame": frame_label,
                "logical_file_index": item["logical_file_index"],
                "reason": item["error"],
            })
            continue

        result = item["result"]
        if not result["curves"]:
            reason = "Frame holds no scalar channels that can be read as depth curves."
            if frame_name:
                raise RuntimeError(f"Frame '{frame_label}' {reason[0].lower()}{reason[1:]}")
            skipped_frames.append({
                "frame": frame_label,
                "logical_file_index": item["logical_file_index"],
                "reason": reason,
            })
            continue

        well_meta = result["well_metadata"]
        well_name = str(well_meta.get("WELL") or "Unknown")
        depths, original_depths, frame_meta, depth_info = _convert_well_depths(
            conn, project_id, result, well_meta
        )
        # Resolve alias/family metadata before opening the write transaction.
        # Reads there are harmless; keeping them out also keeps the write
        # transaction focused on rows.
        prepared_curves = [
            (curve, _curve_metadata(conn, curve)) for curve in result["curves"]
        ]
        # Waveforms are compact-cast outside the transaction too. A channel
        # that cannot be stored compactly (values out of the int32 range)
        # skips itself with a reason instead of rolling back the whole frame.
        prepared_waveforms: list[dict[str, Any]] = []
        skipped_waveforms: list[dict[str, Any]] = []
        for waveform in result["waveforms"]:
            try:
                prepared_waveforms.append(waveform_store.prepare_waveform(waveform))
            except ValueError as exc:
                skipped_waveforms.append({
                    "mnemonic": waveform["mnemonic_original"],
                    "reason": str(exc),
                })

        # Per-frame transaction: the dataset, its curve rows, and its data
        # land together or not at all. Reading the vault path through
        # get_file_path() previously left a pending result stream on the
        # shared connection and stalled this transaction's COMMIT; that helper
        # now drains its query before returning.
        conn.execute("BEGIN TRANSACTION")
        try:
            well_id = well_cache.get(well_name)
            created_well = False
            if not well_id:
                well_id = find_existing_well(conn, well_name, project_id)
                if not well_id:
                    well_id = create_well(conn, well_meta, project_id, user_id)
                    created_well = True

            dataset_id = str(uuid.uuid4())
            dataset_name = get_unique_dataset_name(conn, well_id, frame_label)
            waveform_channels = json.dumps([
                wf["mnemonic_original"] for wf in prepared_waveforms
            ])
            conn.execute(
                "INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type,"
                " source_file_id, date_loaded, loaded_by, depth_type, waveform_channels)"
                " VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, 'MD', ?)",
                (dataset_id, well_id, dataset_name, "DLIS", file_id, user_id, waveform_channels),
            )
            curve_ids: list[str] = []
            value_arrays: list = []
            flag_arrays: list = []
            units: list[str] = []
            rows_written = 0
            for curve, metadata in prepared_curves:
                curve_id, values, flags, unit = _insert_curve_row(
                    conn, curve, well_id, dataset_id, frame_meta, user_id,
                    metadata=metadata,
                )
                curve_ids.append(curve_id)
                value_arrays.append(values)
                flag_arrays.append(flags)
                units.append(unit)
                rows_written += len(values)
            # One registered relation per frame (also the fast path).
            bulk_insert_curves_data(
                conn,
                curve_ids,
                [depths] * len(curve_ids),
                value_arrays,
                flag_arrays,
                units,
                [original_depths] * len(curve_ids),
            )
            for waveform in prepared_waveforms:
                waveform_store.insert_waveform_channel(
                    conn,
                    dataset_id=dataset_id,
                    well_id=well_id,
                    channel=waveform,
                    depths=depths,
                    depths_original=original_depths,
                    user_id=user_id,
                )
            waveforms_written = len(prepared_waveforms)
            curves_written = len(curve_ids)
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise

        if created_well:
            wells_created += 1
        well_cache[well_name] = well_id
        well_names.setdefault(well_id, well_name)
        if first_depth_info is None:
            first_depth_info = depth_info

        # Same-dataset duplicates only (e.g. a frame carrying one mnemonic twice):
        # cross-dataset same-name curves are legitimate versions and stay active
        # for the ambiguity UX. Scoped to the just-written dataset.
        from services.curve_dedupe import dedupe_duplicate_curves
        dedupe_duplicate_curves(conn, well_id, dataset_id=dataset_id, actor_user_id=user_id)

        total_curves += curves_written
        total_rows += rows_written
        total_waveforms += waveforms_written
        datasets.append({
            "dataset_id": dataset_id,
            "dataset_name": dataset_name,
            "well_id": well_id,
            "well_name": well_name,
            "frame": frame_label,
            "logical_file_index": item["logical_file_index"],
            "curves_written": curves_written,
            "rows_written": rows_written,
            "skipped_channels": [
                skipped["mnemonic"] for skipped in result["skipped_channels"]
            ],
            "waveform_channels": [
                wf["mnemonic_original"] for wf in prepared_waveforms
            ],
            "skipped_waveform_channels": skipped_waveforms,
            **depth_info,
        })

    if not datasets:
        detail = "; ".join(
            f"{item['frame']}: {item['reason']}" for item in skipped_frames
        ) or "the file holds no frames"
        raise RuntimeError(
            f"No frames from '{filename}' could be loaded as depth curves. {detail}"
        )

    first_well_id = next(iter(well_names))
    conn.execute(
        "UPDATE vault_files SET well_id = ? WHERE file_path = ?",
        (first_well_id, vault_file_path),
    )
    for well_id, well_name in well_names.items():
        log_dlis_load(conn, user_id, well_id, well_name, filename)

    cleanup_empty_curves(conn)

    from services.coverage_backfill import backfill_in_background
    backfill_in_background()

    stats: dict[str, Any] = {
        "wells_created": wells_created,
        "datasets_created": len(datasets),
        "curves_written": total_curves,
        "rows_written": total_rows,
        "waveform_channels_written": total_waveforms,
        "frames_loaded": len(datasets),
        "frames_skipped": len(skipped_frames),
    }
    if first_depth_info:
        stats.update(first_depth_info)

    return {
        "status": "complete",
        "well_id": first_well_id,
        "stats": stats,
        "datasets": datasets,
        "skipped_frames": skipped_frames,
    }


def _convert_well_depths(conn, project_id: str, result: dict, well_meta: dict) -> tuple:
    """Project-unit depths plus untouched originals; originals stay in depth_original."""
    project_unit = project_unit_system(conn, project_id)
    raw = np.asarray(result["primary_depths"], dtype=float)
    depths, factor = convert_depths(
        raw,
        result.get("index_unit") or well_meta.get("STRT_UNIT"),
        project_unit,
    )
    meta = dict(well_meta)
    if factor is not None and factor != 1.0:
        meta["STRT"] = float(well_meta.get("STRT", 0) or 0) * factor
        meta["STOP"] = float(well_meta.get("STOP", 0) or 0) * factor
    info = {
        "depth_unit_original": (result.get("index_unit") or well_meta.get("STRT_UNIT")) or None,
        "depth_unit_project": project_unit,
        "depth_conversion_applied": factor is not None and factor != 1.0,
    }
    return depths, raw, meta, info


def _curve_metadata(conn, curve: dict) -> dict[str, Any]:
    """Alias/measurement/family resolution for one channel.

    Resolved before the write transaction so the transaction only performs
    row writes and one registered bulk insert.
    """
    mnemonic = curve["mnemonic_standard"] or curve["mnemonic_original"]
    resolved = resolve_column(conn, mnemonic, dataset_type="dlis")
    auto_measurement = resolved["measurement"] if resolved.get("confidence", 0) >= 0.5 else None
    return {
        "measurement": auto_measurement,
        "measurement_source": "auto" if auto_measurement else None,
        "family": resolve_family(conn, mnemonic),
    }


def _insert_curve_row(conn, curve: dict, well_id: str, dataset_id: str,
                      well_meta: dict, user_id: str,
                      metadata: dict[str, Any] | None = None):
    """Insert one curve row; its data is written later in one bulk insert.

    Returns ``(curve_id, values, flags, unit)``.
    """
    mnemonic = curve["mnemonic_standard"] or curve["mnemonic_original"]
    values = np.asarray(curve["data"]["values"], dtype=float)
    flags = np.asarray(curve["data"]["quality_flags"], dtype=np.int32)
    unit = curve["unit_original"]
    point_count = len(values)
    curve_id = str(uuid.uuid4())

    if metadata is None:
        metadata = _curve_metadata(conn, curve)

    conn.execute(
        "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name,"
        " curve_name_original, curve_type, unit_original, unit, depth_from,"
        " depth_to, point_count, date_loaded, loaded_by, measurement, measurement_source,"
        " family, valid_count, total_count)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?, ?)",
        (curve_id, dataset_id, well_id, mnemonic, curve["mnemonic_original"], mnemonic,
         unit, unit, well_meta.get("STRT", 0), well_meta.get("STOP", 0),
         point_count, user_id, metadata["measurement"], metadata["measurement_source"],
         metadata["family"], valid_count(flags), point_count),
    )
    return curve_id, values, flags, unit
