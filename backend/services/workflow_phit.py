from __future__ import annotations

from typing import Any

import numpy as np

from petrophysics.equations.porosity.bateman_konen import compute
from services.workflow_vshale_endpoints import row_key

DEFAULT_DENSITY_FEATURE = "bulk_density"
DEFAULT_NEUTRON_FEATURE = "neutron_porosity"
DEFAULT_RHO_MF = 1.0


def density_feature(config: dict[str, Any]) -> str:
    raw = config.get("densityFeature")
    if isinstance(raw, str) and raw.strip():
        return raw.strip()
    return DEFAULT_DENSITY_FEATURE


def neutron_feature(config: dict[str, Any]) -> str:
    raw = config.get("neutronFeature")
    if isinstance(raw, str) and raw.strip():
        return raw.strip()
    return DEFAULT_NEUTRON_FEATURE


def rho_mf(config: dict[str, Any]) -> float:
    try:
        value = float(config.get("rhoMf", DEFAULT_RHO_MF))
    except (TypeError, ValueError) as exc:
        raise ValueError("Mud filtrate density (rhoMf) must be a number in g/cc.") from exc
    if not np.isfinite(value) or value <= 0:
        raise ValueError("Mud filtrate density (rhoMf) must be a positive number in g/cc.")
    return value


def depth_tolerance(config: dict[str, Any]) -> float:
    try:
        tolerance = float(config.get("depthTolerance") or 0.01)
    except (TypeError, ValueError) as exc:
        raise ValueError("Depth tolerance must be a number.") from exc
    if tolerance <= 0:
        raise ValueError("Depth tolerance must be above zero.")
    return tolerance


def phit_curve_name(config: dict[str, Any]) -> str:
    raw = config.get("curveName")
    if isinstance(raw, str) and raw.strip():
        return raw.strip()
    return "PHIT_DN"


def matrix_curve_name(config: dict[str, Any]) -> str:
    raw = config.get("matrixCurveName")
    if isinstance(raw, str) and raw.strip():
        return raw.strip()
    return "RHOMA_DN"


def row_config(config: dict[str, Any], primary: dict[str, Any]) -> dict[str, Any]:
    patch = (config.get("row_overrides") or {}).get(row_key(primary), {})
    if not isinstance(patch, dict):
        return config
    return {**config, **patch}


def zone_config(config: dict[str, Any], well_id: str, zone_id: str) -> dict[str, Any]:
    """Effective config for one zone: global, then the well:full patch,
    then the well:zone patch. Zones without an explicit patch resolve
    exactly like the well level, so untouched zones never shift."""
    merged = dict(config)
    overrides = config.get("row_overrides") or {}
    for key in (f"{well_id}:full", f"{well_id}:{zone_id}"):
        patch = overrides.get(key)
        if isinstance(patch, dict):
            merged.update(patch)
    return merged


def compute_phit(conn, scope: dict[str, Any], config: dict[str, Any]) -> list[dict[str, Any]]:
    """Bateman-Konen crossplot porosity per well in scope.

    Density depths are the output backbone: each density sample pairs
    with the nearest neutron sample within depth tolerance, otherwise
    that frame is NaN. Zero-division frames (PHI_Da == PHI_Na,
    PHIT == 1) and non-finite inputs yield NaN per frame instead of
    raising. Wells without a density/neutron pair or without any
    usable overlap are skipped with a note; total failure still errors.

    Per-row config overrides live under ``row_overrides`` keyed by
    ``{well_id}:{zone_id}`` or ``{well_id}:full``, using the same keys
    as the node config (e.g. ``{"rhoMf": 1.2}``). Overridden zones are
    recomputed with their own filtrate/tolerance; untouched zones keep
    the well-level computation.
    """
    resolved = scope.get("resolved") or []
    if not resolved:
        raise ValueError("Connect a Scope node to the PHIT node's scope input first.")
    density = density_feature(config)
    neutron = neutron_feature(config)
    # Validate the global config early so a bad rhoMf fails fast even when
    # every row carries its own override.
    rho_mf(config)
    depth_tolerance(config)
    pairs = _well_pairs(resolved, density, neutron)
    results: list[dict[str, Any]] = []
    skipped: list[str] = []
    for well_id, density_row, neutron_row in pairs:
        current = row_config(config, density_row)
        report = _phit_pair(conn, density_row, neutron_row, rho_mf(current), depth_tolerance(current), config)
        if report is None:
            skipped.append(str(density_row.get("well_name") or well_id))
            continue
        results.append(report)
    if not results:
        raise ValueError(
            f"No usable '{density}' + '{neutron}' overlap in the scope. "
            "Check quality flags, the depth range, and the depth tolerance."
        )
    for report in results:
        report["summary"]["skipped_wells"] = sorted(set(skipped))
    return results


def _well_pairs(
    resolved: list[dict[str, Any]], density: str, neutron: str
) -> list[tuple[str, dict[str, Any], dict[str, Any]]]:
    density_rows = [row for row in resolved if isinstance(row, dict) and _matches(row, density)]
    neutron_rows = [row for row in resolved if isinstance(row, dict) and _matches(row, neutron)]
    if not density_rows:
        raise ValueError(
            f"No bulk density curve matching '{density}' in the scope. "
            "Add it to the Scope requirements (measurement or mnemonic)."
        )
    if not neutron_rows:
        raise ValueError(
            f"No neutron curve matching '{neutron}' in the scope. "
            "Add it to the Scope requirements (measurement or mnemonic)."
        )
    by_well: dict[str, dict[str, list[dict[str, Any]]]] = {}
    for row in density_rows:
        by_well.setdefault(str(row.get("well_id")), {"density": [], "neutron": []})["density"].append(row)
    for row in neutron_rows:
        by_well.setdefault(str(row.get("well_id")), {"density": [], "neutron": []})["neutron"].append(row)
    pairs = []
    for well_id, rows in by_well.items():
        if not rows["density"] or not rows["neutron"]:
            continue
        # Prefer curves from the same dataset so depth sampling matches.
        neutron_by_dataset = {str(row.get("dataset_id")): row for row in rows["neutron"]}
        density_row = rows["density"][0]
        neutron_row = neutron_by_dataset.get(str(density_row.get("dataset_id")), rows["neutron"][0])
        pairs.append((well_id, density_row, neutron_row))
    if not pairs:
        raise ValueError(
            f"No well holds both '{density}' and '{neutron}'. "
            "Scope a well (or dataset pair) that carries both curves."
        )
    return pairs


def _phit_pair(conn, density_row, neutron_row, filtrate, tolerance, config) -> dict[str, Any] | None:
    well_id = str(density_row.get("well_id"))
    well_name = str(density_row.get("well_name") or well_id)
    rb_depths, rb_values = _curve_series(conn, density_row)
    n_depths, n_values = _curve_series(conn, neutron_row)
    if not rb_depths.size or not n_depths.size:
        return None
    phi_n = _nearest_within(n_depths, n_values, rb_depths, tolerance)
    with np.errstate(divide="ignore", invalid="ignore", over="ignore"):
        out = compute(rb_values, phi_n, filtrate)
    phit = np.asarray(out["phit"], dtype=float)
    rho_ma_a = np.asarray(out["rho_ma_a"], dtype=float)
    zone_details = _apply_zone_overrides(
        rb_depths, rb_values, n_depths, n_values, density_row, config, well_id, phit, rho_ma_a
    )
    if not bool(np.isfinite(phit).any()):
        return None
    return {
        "well_id": well_id,
        "well_name": well_name,
        "dataset_id": str(density_row.get("dataset_id")),
        "depth": [round(float(item), 3) for item in rb_depths.tolist()],
        "phit": {
            "well_id": well_id,
            "dataset_id": str(density_row.get("dataset_id")),
            "source_curve_id": str(density_row.get("curve_id")),
            "curve_name": phit_curve_name(config),
            "unit": "v/v",
            "depth": [round(float(item), 3) for item in rb_depths.tolist()],
            "value": [None if not np.isfinite(item) else round(float(item), 4) for item in phit.tolist()],
        },
        "matrix": {
            "well_id": well_id,
            "dataset_id": str(density_row.get("dataset_id")),
            "source_curve_id": str(density_row.get("curve_id")),
            "curve_name": matrix_curve_name(config),
            "unit": "g/cc",
            "depth": [round(float(item), 3) for item in rb_depths.tolist()],
            "value": [None if not np.isfinite(item) else round(float(item), 4) for item in rho_ma_a.tolist()],
        },
        "summary": {
            "well_id": well_id,
            "well_name": well_name,
            "method": "bateman_konen",
            "rho_mf_used": filtrate,
            "density_curve": str(density_row.get("curve_name") or "?"),
            "neutron_curve": str(neutron_row.get("curve_name") or "?"),
            "paired_count": int(np.isfinite(phi_n).sum()),
            "point_count": int(np.isfinite(phit).sum()),
            "matrix_point_count": int(np.isfinite(rho_ma_a).sum()),
            "zone_details": zone_details,
        },
    }


def _apply_zone_overrides(
    rb_depths: np.ndarray,
    rb_values: np.ndarray,
    n_depths: np.ndarray,
    n_values: np.ndarray,
    density_row: dict[str, Any],
    config: dict[str, Any],
    well_id: str,
    phit: np.ndarray,
    rho_ma_a: np.ndarray,
) -> list[dict[str, Any]]:
    """Recompute overridden zone segments in place.

    Each zone carrying an explicit `row_overrides` patch is recomputed
    with its own filtrate/tolerance over the density backbone. Zones
    without a patch keep the well-level computation, so runs without
    overrides are numerically identical to the unsegmented path. Later
    zones win on overlapping depths, in interval order.
    """
    zones = density_row.get("zones") or density_row.get("intervals") or []
    overrides = config.get("row_overrides") or {}
    details: list[dict[str, Any]] = []
    pending: list[tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, dict[str, Any]]] = []
    for zone in zones:
        zone_id = zone.get("zone_id")
        if not zone_id:
            continue
        patch = overrides.get(f"{well_id}:{zone_id}")
        if not isinstance(patch, dict) or not patch:
            continue
        seg_cfg = zone_config(config, well_id, str(zone_id))
        zone_name = str(zone.get("zone_name") or zone_id)
        try:
            seg_filtrate = rho_mf(seg_cfg)
            seg_tolerance = depth_tolerance(seg_cfg)
        except ValueError as exc:
            raise ValueError(f"{exc} (zone {zone_name!r})") from exc
        seg = _zone_mask(rb_depths, zone)
        seg_phi_n = _nearest_within(n_depths, n_values, rb_depths, seg_tolerance)
        with np.errstate(divide="ignore", invalid="ignore", over="ignore"):
            seg_out = compute(rb_values, seg_phi_n, seg_filtrate)
        pending.append((
            seg,
            np.asarray(seg_out["phit"], dtype=float),
            np.asarray(seg_out["rho_ma_a"], dtype=float),
            seg_phi_n,
            {"key": f"{well_id}:{zone_id}", "zone_name": zone_name, "rho_mf_used": seg_filtrate},
        ))
    for seg, seg_phit, seg_ma, _seg_phi_n, meta in pending:
        phit[seg] = seg_phit[seg]
        rho_ma_a[seg] = seg_ma[seg]
    for seg, _seg_phit, _seg_ma, seg_phi_n, meta in pending:
        details.append({
            **meta,
            "paired_count": int(np.isfinite(seg_phi_n[seg]).sum()),
            "point_count": int(np.isfinite(phit[seg]).sum()),
        })
    return details


def _zone_mask(depths: np.ndarray, zone: dict[str, Any]) -> np.ndarray:
    top = zone.get("top_md")
    base = zone.get("base_md")
    if top is None or base is None:
        return np.zeros(depths.shape, dtype=bool)
    return (depths >= float(top)) & (depths <= float(base))


def _curve_series(conn, row: dict[str, Any]) -> tuple[np.ndarray, np.ndarray]:
    rows = conn.execute(
        "SELECT depth, value, quality_flag FROM curve_data WHERE curve_id = ? ORDER BY depth",
        [str(row.get("curve_id"))],
    ).fetchall()
    depths = np.array([item[0] for item in rows], dtype=float)
    values = np.array(
        [item[1] if item[2] < 3 and item[1] is not None else np.nan for item in rows],
        dtype=float,
    )
    return depths, values


def _nearest_within(
    source_depths: np.ndarray, source_values: np.ndarray, targets: np.ndarray, tolerance: float
) -> np.ndarray:
    """Nearest source value per target depth, NaN when beyond tolerance."""
    indices = np.searchsorted(source_depths, targets)
    paired = np.full(targets.shape, np.nan)
    for i, depth in enumerate(targets.tolist()):
        candidates = []
        if indices[i] < len(source_depths):
            candidates.append(indices[i])
        if indices[i] > 0:
            candidates.append(indices[i] - 1)
        if not candidates:
            continue
        best = min(candidates, key=lambda j: abs(float(source_depths[j]) - depth))
        if abs(float(source_depths[best]) - depth) <= tolerance and np.isfinite(source_values[best]):
            paired[i] = float(source_values[best])
    return paired


def _matches(row: dict[str, Any], value: str) -> bool:
    wanted = value.lower()
    requirement = row.get("requirement")
    if isinstance(requirement, dict) and str(requirement.get("value") or "").lower() == wanted:
        return True
    return str(row.get("measurement") or "").lower() == wanted or str(
        row.get("curve_name") or ""
    ).lower() == wanted
