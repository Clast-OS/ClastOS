"""Apply reusable depth shift tables to datasets or individual curves."""

from __future__ import annotations

import json
import uuid
from typing import Any, List, Optional

import numpy as np

from petrophysics.depth_align import prepare_anchors
from services.commit_helpers import bulk_insert_curve_data, get_commit_context
from services.curve_family import resolve_family
from services.dataset_naming import get_unique_dataset_name
from services.depth_align import load_curve_series


def _shift_depths(depths: np.ndarray, anchors: List[tuple], inverse: bool = False) -> np.ndarray:
    refs = np.asarray([a[0] for a in anchors], dtype=float)
    tgts = np.asarray([a[1] for a in anchors], dtype=float)
    order = np.argsort(refs)
    refs = refs[order]
    tgts = tgts[order]
    if inverse:
        # map target depths -> reference depths
        out = np.interp(depths, tgts, refs)
        shift_top = refs[0] - tgts[0]
        shift_bottom = refs[-1] - tgts[-1]
        out[depths < tgts[0]] = depths[depths < tgts[0]] + shift_top
        out[depths > tgts[-1]] = depths[depths > tgts[-1]] + shift_bottom
    else:
        out = np.interp(depths, refs, tgts)
        shift_top = tgts[0] - refs[0]
        shift_bottom = tgts[-1] - refs[-1]
        out[depths < refs[0]] = depths[depths < refs[0]] + shift_top
        out[depths > refs[-1]] = depths[depths > refs[-1]] + shift_bottom
    return out



def _is_depth_ref(conn, curve_id: str, name: str) -> bool:
    # Prefer measurement metadata (Measured Depth) over hardcoded mnemonics.
    try:
        row = conn.execute("SELECT measurement FROM curves WHERE curve_id = ?", [curve_id]).fetchone()
        meas = (row[0] or "") if row else ""
        if "depth" in meas.lower():
            return True
    except Exception:
        pass
    n = (name or "").upper()
    return ("TDEP" in n) or ("DEPTH" in n) or n in ("MD", "TVD", "DEPT")


def _preserve_original(conn, curve_id: str, dataset_id: str, name: str) -> None:
    orig_name = name + "_orig"
    existing = conn.execute(
        "SELECT 1 FROM curves WHERE dataset_id = ? AND UPPER(curve_name) = UPPER(?) AND is_active = TRUE",
        [dataset_id, orig_name],
    ).fetchone()
    if existing:
        return
    series = load_curve_series(conn, curve_id)
    depths = np.asarray(series["depths"], dtype=float)
    values = np.asarray(series["values"], dtype=float)
    flags = np.where(np.isfinite(values), 0, 3).astype(int)
    # Inherit measurement/properties from the parent curve.
    _pp = conn.execute(
        "SELECT measurement, measurement_source, tool_code, family, sample_rate, "
        "null_value, unit_conversion_applied, unit_conversion_note "
        "FROM curves WHERE curve_id = ?",
        [curve_id],
    ).fetchone()
    if _pp is None:
        _pp = (None, None, None, None, None, None, None, None)
    (_pm, _pms, _pt, _pf, _psr, _pnull, _puca, _pucn) = _pp

    project_id, user_id = get_commit_context(conn)
    new_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, "
        "curve_type, unit_original, unit, depth_from, depth_to, point_count, min_value, max_value, "
        "mean_value, version_number, loaded_by, parent_curve_id, processing_note, "
        "family, valid_count, total_count, measurement, measurement_source, tool_code, "
        "sample_rate, null_value, unit_conversion_applied, unit_conversion_note) "
        "VALUES (?, ?, ?, ?, ?, 'workflow', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            new_id, dataset_id, series["well_id"] if "well_id" in series else None, orig_name, series["curve_name"],
            series["unit"], series["unit"],
            float(depths[0]) if depths.size else 0.0, float(depths[-1]) if depths.size else 0.0,
            int(np.isfinite(values).sum()),
            float(np.nanmin(values)) if np.isfinite(values).any() else 0.0,
            float(np.nanmax(values)) if np.isfinite(values).any() else 0.0,
            float(np.nanmean(values)) if np.isfinite(values).any() else 0.0,
            1, user_id, curve_id, "Original preserved before depth shift",
            (_pf or resolve_family(conn, orig_name)), int(np.isfinite(values).sum()), int(values.size),
            _pm, _pms, _pt, _psr, _pnull, bool(_puca) if _puca is not None else False, _pucn,
        ],
    )
    bulk_insert_curve_data(conn, new_id, depths, values, flags, series["unit"])

def save_shift_table(conn, well_id: Optional[str], name: str, anchors: List[dict]) -> dict:
    pairs = []
    for a in anchors:
        if isinstance(a, (list, tuple)):
            pairs.append((float(a[0]), float(a[1])))
        elif isinstance(a, dict):
            pairs.append((float(a.get("ref_depth", a.get("refDepth", a.get("ref_depth")))), float(a.get("tgt_depth", a.get("tgtDepth", a.get("tgt_depth"))))))
        else:
            pairs.append((float(a[0]), float(a[1])))
    prepare_anchors(pairs)
    table_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO depth_shift_tables (table_id, well_id, table_name, anchors_json, created_by) VALUES (?, ?, ?, ?, ?)",
        [table_id, well_id, name, json.dumps(pairs), "user"],
    )
    return {"table_id": table_id, "table_name": name, "well_id": well_id, "anchors": pairs}


def list_shift_tables(conn, well_id: Optional[str] = None) -> List[dict]:
    if well_id:
        rows = conn.execute(
            "SELECT table_id, well_id, table_name, anchors_json, created_date FROM depth_shift_tables WHERE is_active = TRUE AND well_id = ? ORDER BY created_date DESC",
            [well_id],
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT table_id, well_id, table_name, anchors_json, created_date FROM depth_shift_tables WHERE is_active = TRUE ORDER BY created_date DESC",
        ).fetchall()
    out = []
    for r in rows:
        out.append({"table_id": r[0], "well_id": r[1], "table_name": r[2],
                    "anchors": json.loads(r[3]), "created_date": str(r[4])})
    return out


def get_shift_table(conn, table_id: str) -> dict:
    row = conn.execute(
        "SELECT table_id, well_id, table_name, anchors_json, created_date FROM depth_shift_tables WHERE table_id = ? AND is_active = TRUE",
        [table_id],
    ).fetchone()
    if row is None:
        raise FileNotFoundError(f"Shift table {table_id!r} not found.")
    return {"table_id": row[0], "well_id": row[1], "table_name": row[2],
            "anchors": json.loads(row[3]), "created_date": str(row[4])}


def delete_shift_table(conn, table_id: str) -> None:
    conn.execute("UPDATE depth_shift_tables SET is_active = FALSE WHERE table_id = ?", [table_id])


def _shift_one_curve(conn, curve_id: str, anchors: List[tuple], new_curve_name: Optional[str] = None, dataset_id: Optional[str] = None, preserve_sampling: bool = True, in_place: bool = False, inverse: bool = False, preserve_curve_name: bool = False) -> dict:
    series = load_curve_series(conn, curve_id)
    depths = np.asarray(series["depths"], dtype=float)
    values = np.asarray(series["values"], dtype=float)
    new_depths = _shift_depths(depths, anchors, inverse=inverse)
    # reorder by new depths ascending (stable)
    order = np.argsort(new_depths, kind="stable")
    new_depths = new_depths[order]
    new_values = values[order]
    # preserve sampling rate: resample onto original depth grid
    if preserve_sampling and depths.size > 1:
        orig_grid = np.sort(depths)
        # interp new_values (on new_depths) back onto orig_grid
        new_values = np.interp(orig_grid, new_depths, new_values)
        new_depths = orig_grid.copy()
    # edge padding: ensure no data is lost at the top/bottom after shifting.
    # Pad the shifted curve with edge values so the full original depth range
    # is covered (matches the constant-shift behaviour the user expects).
    if depths.size > 1 and new_depths.size > 0:
        orig_min = float(np.nanmin(depths))
        orig_max = float(np.nanmax(depths))
        sd = np.asarray(new_depths, dtype=float)
        sv = np.asarray(new_values, dtype=float)
        if sd[0] > orig_min:
            sd = np.insert(sd, 0, orig_min)
            sv = np.insert(sv, 0, sv[0])
        if sd[-1] < orig_max:
            sd = np.append(sd, orig_max)
            sv = np.append(sv, sv[-1])
        # re-sort (inserts may have broken order)
        order = np.argsort(sd, kind="stable")
        new_depths = sd[order]
        new_values = sv[order]
    # resolve dataset_id if needed
    if dataset_id is None:
        _r = conn.execute("SELECT dataset_id FROM curves WHERE curve_id = ?", [curve_id]).fetchone()
        dataset_id = _r[0] if _r else None
    # preserve original depth reference as *_orig (before overwriting)
    if _is_depth_ref(conn, curve_id, series["curve_name"]) and dataset_id is not None:
        _preserve_original(conn, curve_id, dataset_id, series["curve_name"])
    # in-place overwrite
    if in_place:
        vals = new_values
        flags = np.where(np.isfinite(vals), 0, 3).astype(int)
        conn.execute("DELETE FROM curve_data WHERE curve_id = ?", [curve_id])
        bulk_insert_curve_data(conn, curve_id, new_depths, vals, flags, series["unit"])
        conn.execute(
            "UPDATE curves SET depth_from = ?, depth_to = ?, point_count = ?, min_value = ?, max_value = ?, mean_value = ? WHERE curve_id = ?",
            [float(new_depths[0]), float(new_depths[-1]), int(np.isfinite(vals).sum()),
             float(np.nanmin(vals)), float(np.nanmax(vals)), float(np.nanmean(vals)), curve_id],
        )
        return {"curve_id": curve_id, "curve_name": series["curve_name"], "dataset_id": dataset_id or "", "skipped": False}
    project_id, user_id = get_commit_context(conn)
    # load dataset_id from curves table (only if not explicitly provided)
    row = conn.execute("SELECT dataset_id, well_id FROM curves WHERE curve_id = ?", [curve_id]).fetchone()
    orig_dataset_id, well_id = row[0], row[1]
    if dataset_id is None:
        dataset_id = orig_dataset_id
    # Inherit measurement/properties from the parent curve so shifted
    # curves keep their display defaults, colors, and crossplot identity.
    _parent_props = conn.execute(
        "SELECT measurement, measurement_source, tool_code, family, sample_rate, "
        "null_value, unit_conversion_applied, unit_conversion_note "
        "FROM curves WHERE curve_id = ?",
        [curve_id],
    ).fetchone()
    if _parent_props is None:
        _parent_props = (None, None, None, None, None, None, None, None)
    (_p_meas, _p_meas_src, _p_tool, _p_family, _p_sr, _p_null,
     _p_uca, _p_ucn) = _parent_props

    # create curve
    if new_curve_name:
        curve_name = new_curve_name
    elif preserve_curve_name:
        curve_name = series["curve_name"]
    else:
        curve_name = series["curve_name"] + "_shifted"
    # unique name
    existing = conn.execute(
        "SELECT curve_name FROM curves WHERE dataset_id = ? AND is_active = TRUE", [dataset_id]
    ).fetchall()
    names = {r[0] for r in existing}
    base = curve_name
    idx = 2
    while curve_name in names:
        curve_name = f"{base}_{idx}"
        idx += 1
    curve_id_new = str(uuid.uuid4())
    vals = new_values
    flags = np.where(np.isfinite(vals), 0, 3).astype(int)
    conn.execute(
        "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, "
        "curve_type, unit_original, unit, depth_from, depth_to, point_count, min_value, max_value, "
        "mean_value, version_number, loaded_by, parent_curve_id, processing_note, "
        "family, valid_count, total_count, measurement, measurement_source, tool_code, "
        "sample_rate, null_value, unit_conversion_applied, unit_conversion_note) "
        "VALUES (?, ?, ?, ?, ?, 'workflow', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            curve_id_new, dataset_id, well_id, curve_name, series["curve_name"], series["unit"], series["unit"],
            float(new_depths[0]), float(new_depths[-1]), int(np.isfinite(vals).sum()),
            float(np.nanmin(vals)), float(np.nanmax(vals)), float(np.nanmean(vals)), 1,
            user_id, curve_id, "Depth shift applied",
            (_p_family or resolve_family(conn, curve_name)), int(np.isfinite(vals).sum()), int(vals.size),
            _p_meas, _p_meas_src, _p_tool,
            _p_sr, _p_null, bool(_p_uca) if _p_uca is not None else False, _p_ucn,
        ],
    )
    bulk_insert_curve_data(conn, curve_id_new, new_depths, vals, flags, series["unit"])
    return {"curve_id": curve_id_new, "curve_name": curve_name, "dataset_id": dataset_id}


def apply_shift_table(conn, table_id: str, target_dataset_id: str,
                      mode: str = "dataset", target_curve_id: Optional[str] = None,
                      new_dataset_name: Optional[str] = None,
                      create_new_dataset: bool = True, preserve_sampling: bool = True) -> dict:
    table = get_shift_table(conn, table_id)
    anchors = table["anchors"]
    prepare_anchors(anchors)
    pairs = [(float(a[0]), float(a[1])) for a in anchors]

    if mode == "curve":
        if not target_curve_id:
            raise ValueError("target_curve_id is required for curve mode.")
        res = _shift_one_curve(conn, target_curve_id, pairs, preserve_sampling=preserve_sampling, in_place=not create_new_dataset, inverse=True)
        return {"mode": "curve", **res}

    # dataset mode: in-place overwrite
    if not create_new_dataset:
        curve_rows = conn.execute(
            "SELECT curve_id FROM curves WHERE dataset_id = ? AND is_active = TRUE",
            [target_dataset_id],
        ).fetchall()
        created = []
        for (cid,) in curve_rows:
            res = _shift_one_curve(conn, cid, pairs, preserve_sampling=preserve_sampling, in_place=True, inverse=True)
            created.append(res)
        return {"mode": "dataset", "dataset_id": target_dataset_id, "in_place": True, "curves": created}

    # dataset mode: create new dataset with all curves shifted
    rows = conn.execute(
        "SELECT dataset_id, well_id, dataset_name FROM datasets WHERE dataset_id = ? AND is_active = TRUE",
        [target_dataset_id],
    ).fetchone()
    if rows is None:
        raise FileNotFoundError(f"Dataset {target_dataset_id!r} not found.")
    _, well_id, ds_name = rows
    project_id, user_id = get_commit_context(conn)
    new_name = new_dataset_name or (ds_name + "_shifted")
    new_name = get_unique_dataset_name(conn, well_id, new_name)
    # depth range from first curve? compute after
    new_dataset_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by) "
        "VALUES (?, ?, ?, 'workflow', ?, ?, 'MD', ?)",
        [new_dataset_id, well_id, new_name, 0.0, 0.0, user_id],
    )
    # shift each active curve
    curve_rows = conn.execute(
        "SELECT curve_id FROM curves WHERE dataset_id = ? AND is_active = TRUE",
        [target_dataset_id],
    ).fetchall()
    created = []
    all_depths = []
    for (cid,) in curve_rows:
        res = _shift_one_curve(conn, cid, pairs, dataset_id=new_dataset_id if create_new_dataset else None, preserve_sampling=preserve_sampling, in_place=not create_new_dataset, inverse=True, preserve_curve_name=create_new_dataset)
        created.append(res)
        # track depth range
        s = load_curve_series(conn, res["curve_id"])
        all_depths.extend(list(s["depths"]))
    if all_depths:
        arr = np.asarray(all_depths, dtype=float)
        conn.execute("UPDATE datasets SET depth_from = ?, depth_to = ? WHERE dataset_id = ?",
                     [float(np.nanmin(arr)), float(np.nanmax(arr)), new_dataset_id])
    # Ensure the new dataset has a measured-depth reference curve.
    has_depth = conn.execute(
        "SELECT 1 FROM curves c WHERE c.dataset_id = ? AND c.is_active = TRUE "
        "AND (LOWER(COALESCE(c.measurement,'')) LIKE '%depth%' OR UPPER(c.curve_name) IN ('MD','TVD','DEPT','DEPTH','TDEP'))",
        [new_dataset_id],
    ).fetchone()
    if not has_depth and created:
        # use the first shifted curve's depths
        first_cid = created[0]["curve_id"]
        fs = None
        try:
            fs = load_curve_series(conn, first_cid)
        except Exception:
            fs = None
        if fs is not None:
            _depths = np.asarray(fs["depths"], dtype=float)
            _vals = _depths.copy()
            _flags = np.where(np.isfinite(_vals), 0, 3).astype(int)
            _project_id, _user_id = get_commit_context(conn)
            _did = str(uuid.uuid4())
            conn.execute(
                "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, "
                "curve_type, unit_original, unit, depth_from, depth_to, point_count, min_value, max_value, "
                "mean_value, version_number, loaded_by, parent_curve_id, processing_note, "
                "family, valid_count, total_count, measurement, measurement_source) "
                "VALUES (?, ?, ?, 'MD', 'MD', 'workflow', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Measured Depth', 'gstack')",
                [
                    _did, new_dataset_id, fs["well_id"], fs["unit"], fs["unit"],
                    float(_depths[0]), float(_depths[-1]), int(_depths.size),
                    float(np.nanmin(_vals)), float(np.nanmax(_vals)), float(np.nanmean(_vals)),
                    1, _user_id, None, "Measured depth reference for shifted dataset",
                    resolve_family(conn, "MD"), int(_depths.size), int(_depths.size),
                ],
            )
            bulk_insert_curve_data(conn, _did, _depths, _vals, _flags, fs["unit"])
    return {"mode": "dataset", "dataset_id": new_dataset_id, "dataset_name": new_name,
            "curves": created}
