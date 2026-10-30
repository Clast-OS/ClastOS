"""Sonic Processing Lab routes: inspect, extract, display, and run STC.

The lab and the workflow nodes share one compute path; these routes are the
interactive front door to it. Heavy work (extraction, STC) is either a job or a
route that releases the DB lock before it starts, so the rest of the app keeps
working while a 1.35 GB file is being read.
"""
from __future__ import annotations

import base64
from typing import Any, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from api.errors import server_error
from api.route_helpers import require_project_connection
from database.connection import get_db
from database.connection_project import get_active_project
from services import acoustic_jobs
from services import waveform_lab
from services import workflow_acoustic as svc
from services.acoustic_store import (
    AcousticStoreError,
    cache_dir,
    cache_is_current,
    clear_cache,
    ensure_cache,
    inspect_dlis,
)
from services.service_errors import ActiveProjectRequiredError

router = APIRouter(prefix="/sonic", tags=["sonic"])


# --------------------------------------------------------------------------
# Request models
# --------------------------------------------------------------------------


class SourceRef(BaseModel):
    vaultFileId: Optional[str] = None
    tempId: Optional[str] = None
    datasetId: Optional[str] = None
    projectPath: Optional[str] = None
    #: Only meaningful for a database source: file caches already pin their
    #: channel in the manifest, and re-passing a different one would rebuild.
    waveformChannel: Optional[str] = None


class InspectRequest(SourceRef):
    logicalFileIndex: int = 0
    frame: Optional[str] = None


class InspectUploadRequest(BaseModel):
    filename: str
    content_b64: str
    logicalFileIndex: int = 0
    frame: Optional[str] = None


class ExtractRequest(SourceRef):
    frame: str = "60B"
    waveformChannel: str = "WFA3_MONO"
    depthChannel: Optional[str] = None
    sampleIntervalUs: float = 10.0
    refReceiver: int = 6
    force: bool = False


class SectionRequest(SourceRef):
    depth: float
    nDepths: int = 21
    stride: int = 1
    align: bool = False


class MapRequest(SourceRef):
    depth: float
    mode: str = "R"
    params: dict[str, Any] = Field(default_factory=dict)


class RunRequest(SourceRef):
    mode: str = "RT"
    depthFrom: Optional[float] = None
    depthTo: Optional[float] = None
    params: dict[str, Any] = Field(default_factory=dict)
    wellId: Optional[str] = None
    writeCurves: bool = False
    datasetName: str = "Sonic STC"
    label: Optional[str] = None


class PicksQuery(BaseModel):
    mode: str = "R"
    depthFrom: Optional[float] = None
    depthTo: Optional[float] = None
    maxPoints: int = 20000


class VendorRequest(SourceRef):
    depthFrom: Optional[float] = None
    depthTo: Optional[float] = None


class DeleteCacheRequest(SourceRef):
    pass


class CommitRequest(BaseModel):
    wellId: Optional[str] = None
    datasetName: str = "Sonic STC"
    onConflict: str = "overwrite"


# --------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------


def _http_error(exc: Exception) -> HTTPException:
    if isinstance(exc, (AcousticStoreError, ValueError)):
        return HTTPException(status_code=400, detail=str(exc))
    if isinstance(exc, ActiveProjectRequiredError):
        return HTTPException(status_code=400, detail=str(exc))
    return server_error(exc)


def _project(request: SourceRef) -> str:
    from services.loading_service import resolve_project

    return resolve_project(request.projectPath)


def _source_args(request: SourceRef) -> dict[str, Any]:
    chosen = [bool(request.vaultFileId), bool(request.tempId), bool(request.datasetId)]
    if sum(chosen) > 1:
        raise HTTPException(
            status_code=400,
            detail=(
                "Choose one waveform source: a DLIS file, an upload, or a "
                "dataset already loaded in the project."
            ),
        )
    if not any(chosen):
        raise HTTPException(
            status_code=400,
            detail=(
                "Choose a waveform source first: a DLIS file, an upload, or "
                "waveforms already loaded in the project database."
            ),
        )
    args: dict[str, Any] = {
        "vault_file_id": request.vaultFileId,
        "temp_id": request.tempId,
        "dataset_id": request.datasetId,
    }
    if request.datasetId and request.waveformChannel:
        args["waveform_channel"] = request.waveformChannel
    return args


def _reject_database_source(request: SourceRef, action: str) -> None:
    """Refuse DLIS-only actions on a source that is already in the database."""
    if request.datasetId:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Waveforms already loaded in the project database need no "
                f"{action}. Pick a channel to open them."
            ),
        )


def _open(request: SourceRef, materialize: bool = False, **overrides: Any):
    """Resolve the source and open its cache, holding the DB lock.

    DuckDB connections are not safe for concurrent use; the frontend fires R
    and T map requests in parallel, so the lock must cover resolution and cache
    construction. The returned cache is already materialised (in memory for a
    database source, mmap-backed for a vault file), so callers can read it
    after the lock is released.
    """
    project_path = _project(request)
    args = _source_args(request)
    args.update({key: value for key, value in overrides.items() if value is not None})
    args["materialize"] = materialize
    with get_db.locked_connection() as conn:
        cache, source = svc.open_cache_for_source(conn, project_path, **args)
    return cache, source, project_path


# --------------------------------------------------------------------------
# Sources
# --------------------------------------------------------------------------


@router.get("/database")
def database_sources():
    """Waveforms already loaded in the project database, nested for picking.

    Wells → datasets → channels mirrors the Scope Oracle's universe shape, so
    the lab's picker can drive three linked selects the same way the workflow
    node pickers drive wells, datasets, and curves.
    """
    active_project = get_active_project()
    if not active_project.get("project_id") or not active_project.get("project_path"):
        raise HTTPException(status_code=400, detail="No project is open.")
    try:
        with get_db.locked_connection() as conn:
            return waveform_lab.list_waveform_sources(conn)
    except Exception as exc:
        raise _http_error(exc) from exc


# --------------------------------------------------------------------------
# Inspect / extract
# --------------------------------------------------------------------------


@router.post("/inspect")
def inspect(request: InspectRequest):
    """Header-only structure report: frames, waveform channels, geometry."""
    try:
        _reject_database_source(request, "inspection")
        project_path = _project(request)
        with get_db.locked_connection() as conn:
            source = svc.resolve_source(
                conn,
                project_path,
                vault_file_id=request.vaultFileId,
                temp_id=request.tempId,
            )
            well_id = source.get("well_id")
            cached = cache_is_current(
                cache_dir(project_path, source["file_id"]), source["path"]
            )
        info = inspect_dlis(
            source["path"],
            logical_file_index=int(request.logicalFileIndex),
            frame_name=request.frame,
        )
        info["vault_file_id"] = request.vaultFileId
        info["temp_id"] = request.tempId
        info["well_id"] = well_id
        info["cached"] = cached
        return info
    except HTTPException:
        raise
    except Exception as exc:
        raise _http_error(exc) from exc


@router.post("/inspect-upload")
def inspect_upload(request: InspectUploadRequest):
    """Store an uploaded DLIS, then describe it. Mirrors capillary analyze-upload."""
    try:
        project_path = _project(SourceRef())
        try:
            content = base64.b64decode(request.content_b64, validate=True)
        except (ValueError, TypeError) as exc:
            raise HTTPException(status_code=400, detail="The upload was not valid base64.") from exc
        stored = svc.store_upload(project_path, request.filename, content)
        info = inspect_dlis(
            stored["path"],
            logical_file_index=int(request.logicalFileIndex),
            frame_name=request.frame,
        )
        info["temp_id"] = stored["temp_id"]
        info["vault_file_id"] = None
        info["well_id"] = None
        info["file_size"] = stored["file_size"]
        info["cached"] = False
        return info
    except HTTPException:
        raise
    except Exception as exc:
        raise _http_error(exc) from exc


@router.post("/extract")
def extract(request: ExtractRequest):
    """Build (or reuse) the waveform cache. Returns the manifest."""
    try:
        _reject_database_source(request, "extraction")
        project_path = _project(request)
        with get_db.locked_connection() as conn:
            source = svc.resolve_source(
                conn,
                project_path,
                vault_file_id=request.vaultFileId,
                temp_id=request.tempId,
            )
        directory = cache_dir(project_path, source["file_id"])
        manifest = ensure_cache(
            source["path"],
            directory,
            frame=request.frame,
            waveform_channel=request.waveformChannel,
            depth_channel=request.depthChannel,
            dt_us=float(request.sampleIntervalUs),
            ref_receiver=int(request.refReceiver),
            force=bool(request.force),
        )
        return {
            "cache_dir": directory,
            "well_id": source.get("well_id"),
            "file_name": source.get("file_name"),
            "manifest": manifest,
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise _http_error(exc) from exc


@router.post("/cache/delete")
def delete_cache(request: DeleteCacheRequest):
    """Drop a cache so the next request re-extracts from the DLIS."""
    try:
        _reject_database_source(request, "cache clearing")
        project_path = _project(request)
        with get_db.locked_connection() as conn:
            source = svc.resolve_source(
                conn,
                project_path,
                vault_file_id=request.vaultFileId,
                temp_id=request.tempId,
            )
        directory = cache_dir(project_path, source["file_id"])
        clear_cache(directory)
        return {"cache_dir": directory, "cleared": True}
    except HTTPException:
        raise
    except Exception as exc:
        raise _http_error(exc) from exc


# --------------------------------------------------------------------------
# Display
# --------------------------------------------------------------------------


@router.post("/section")
def section(request: SectionRequest):
    """Raw gathers around one depth, for the wiggle display."""
    cache = None
    try:
        cache, _source, _project_path = _open(request)
        index = _nearest_index(cache, request.depth)
        return svc.section_payload(
            cache,
            index,
            n_depths=int(request.nDepths),
            stride=int(request.stride),
            align=bool(request.align),
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise _http_error(exc) from exc
    finally:
        if cache is not None and getattr(cache, "directory", ""):
            cache.close()


@router.post("/map")
def coherence_map(request: MapRequest):
    """One depth's slowness-time coherence map."""
    cache = None
    try:
        cache, _source, _project_path = _open(request)
        index = _nearest_index(cache, request.depth)
        params = svc.params_from_config(request.params)
        return svc.map_payload(cache, params, index, request.mode)
    except HTTPException:
        raise
    except Exception as exc:
        raise _http_error(exc) from exc
    finally:
        if cache is not None and getattr(cache, "directory", ""):
            cache.close()


@router.post("/vendor")
def vendor(request: VendorRequest):
    """Vendor slowness curves for visual QC comparison."""
    cache = None
    try:
        cache, _source, _project_path = _open(request)
        return svc.vendor_payload(
            cache, depth_min=request.depthFrom, depth_max=request.depthTo
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise _http_error(exc) from exc
    finally:
        if cache is not None and getattr(cache, "directory", ""):
            cache.close()


@router.post("/waveform-info")
def waveform_info(request: SourceRef):
    """Depth range, geometry, and vendor channels of an existing cache."""
    cache = None
    try:
        cache, source, _project_path = _open(request)
        manifest = cache.manifest
        return {
            "cache_dir": source["cache_dir"],
            "source_kind": source.get("source_kind"),
            "dataset_id": source.get("dataset_id"),
            "well_id": source.get("well_id"),
            "well_name": source.get("well_name"),
            "file_name": source.get("file_name"),
            "frame": manifest.get("frame"),
            "waveform_channel": manifest.get("waveform_channel"),
            "depth_channel": manifest.get("depth_channel"),
            "n_levels": cache.n_levels,
            "n_receivers": cache.n_receivers,
            "n_samples": cache.n_samples,
            "dt_us": cache.dt_us,
            "sp_m": [float(value) for value in cache.sp_m],
            "ref_receiver": int(cache.ref_receiver),
            "depth_min_m": manifest.get("depth_min_m"),
            "depth_max_m": manifest.get("depth_max_m"),
            "vendor_channels": sorted((cache.vendor or {}).keys()),
            "source_size": (manifest.get("source") or {}).get("size"),
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise _http_error(exc) from exc
    finally:
        if cache is not None and getattr(cache, "directory", ""):
            cache.close()


# --------------------------------------------------------------------------
# Runs
# --------------------------------------------------------------------------


@router.post("/run")
def run(request: RunRequest):
    """Queue an STC run and return its handle immediately."""
    cache = None
    transferred = False
    try:
        cache, source, _project_path = _open(request)
        params = svc.params_from_config(request.params)
        depth_range = _depth_range(request.depthFrom, request.depthTo)
        well_id = request.wellId or source.get("well_id")
        if source.get("source_kind") == "database":
            from services.acoustic_store import cache_dir as _cache_dir

            directory = _cache_dir(_project_path, f"dataset_{source['dataset_id']}_{(cache.manifest or {}).get('waveform_channel') or 'default'}")
            job_cache = cache
            transferred = True
        else:
            directory = source["cache_dir"]
            job_cache = None
            transferred = False
        job_id = acoustic_jobs.submit(
            directory,
            params,
            request.mode,
            depth_range,
            label=request.label or f"STC {request.mode} · {source.get('file_name') or ''}".strip(),
            well_id=str(well_id) if well_id else None,
            write_curves=bool(request.writeCurves and well_id),
            output_config={
                "dataset_name": request.datasetName,
                # Database sources: keep the outputs in the dataset the
                # waveforms came from (under the SONIC_LAB group). File and
                # upload sources have no dataset, so they fall back to the
                # named get-or-create dataset.
                "dataset_id": source.get("dataset_id"),
            },
            cache=job_cache,
            materialize=source.get("source_kind") == "database",
        )
        return {
            "job_id": job_id,
            "status": "queued",
            "well_id": well_id,
            "wrote_curves": bool(request.writeCurves and well_id),
            "message": (
                "Curves are written when the run finishes."
                if request.writeCurves and well_id
                else "Choose a well (and enable writing) to persist curves."
            ),
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise _http_error(exc) from exc
    finally:
        if cache is not None and not transferred and getattr(cache, "directory", ""):
            cache.close()


@router.get("/jobs")
def list_jobs():
    return {"jobs": acoustic_jobs.list_jobs()}


@router.get("/job/{job_id}")
def job_status(job_id: str):
    try:
        return acoustic_jobs.status(job_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/job/{job_id}/cancel")
def job_cancel(job_id: str):
    try:
        return acoustic_jobs.cancel(job_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.delete("/job/{job_id}")
def job_forget(job_id: str):
    acoustic_jobs.forget(job_id)
    return {"job_id": job_id, "forgotten": True}


@router.get("/job/{job_id}/projection")
def job_projection(
    job_id: str,
    mode: str = "R",
    max_rows: int = 800,
    depth_from: Optional[float] = None,
    depth_to: Optional[float] = None,
):
    """Depth × slowness image for the projection canvas."""
    try:
        run = acoustic_jobs.result_run(job_id)
        window = None if depth_from is None and depth_to is None else (depth_from, depth_to)
        rows = max(1, min(int(max_rows), 4000))
        return svc.projection_payload(run, mode, max_rows=rows, depth_window=window)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise _http_error(exc) from exc


@router.get("/job/{job_id}/picks")
def job_picks(
    job_id: str,
    mode: str = "R",
    depth_from: Optional[float] = None,
    depth_to: Optional[float] = None,
    max_points: int = 20000,
):
    try:
        run = acoustic_jobs.result_run(job_id)
        return svc.picks_payload(
            run,
            mode,
            depth_min=depth_from,
            depth_max=depth_to,
            max_points=max_points,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise _http_error(exc) from exc


@router.post("/job/{job_id}/picks")
def job_picks_window(job_id: str, request: PicksQuery):
    """Windowed pick log (device-friendly variant of the GET above)."""
    try:
        run = acoustic_jobs.result_run(job_id)
        return svc.picks_payload(
            run,
            request.mode,
            depth_min=request.depthFrom,
            depth_max=request.depthTo,
            max_points=int(request.maxPoints),
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise _http_error(exc) from exc


@router.post("/job/{job_id}/commit")
def job_commit(job_id: str, request: CommitRequest):
    """Write a finished run's picks as versioned curves.

    Lets the lab analyse first and decide about persisting later; the workflow
    node writes on completion instead.
    """
    try:
        job = acoustic_jobs.get(job_id)
        run = acoustic_jobs.result_run(job_id)
        well_id = str(request.wellId or job.well_id or "").strip()
        if not well_id:
            raise ValueError(
                "Choose a well before committing: curves are keyed by well."
            )
        from database.connection import get_db

        # Base the commit on the job's own output config so a run started on a
        # database dataset still commits into that dataset (and its SONIC_LAB
        # group) even though the request only restates name and conflict mode.
        commit_config = {
            **(job.output_config or {}),
            "dataset_name": request.datasetName,
            "on_conflict": request.onConflict,
        }
        with get_db.locked_connection() as conn:
            written = svc.persist_curves(conn, run, well_id, commit_config)
        job.curves = written
        return {"job_id": job_id, "well_id": well_id, "curves": written}
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise _http_error(exc) from exc


# --------------------------------------------------------------------------
# Internals
# --------------------------------------------------------------------------


def _nearest_index(cache, depth: float) -> int:
    """Index of the log level closest to ``depth``."""
    if cache.n_levels == 0:
        raise ValueError("The waveform cache is empty.")
    values = cache.depth_m
    index = int(values.searchsorted(float(depth), side="left"))
    if index >= cache.n_levels:
        index = cache.n_levels - 1
    elif index > 0 and abs(values[index - 1] - depth) <= abs(values[index] - depth):
        index -= 1
    return index


def _depth_range(depth_from: Optional[float], depth_to: Optional[float]):
    if depth_from is None and depth_to is None:
        return None
    if depth_from is not None and depth_to is not None and depth_from > depth_to:
        raise ValueError("The depth window is inverted: the top is below the bottom.")
    return (depth_from, depth_to)
