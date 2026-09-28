"""Local decision gate for agent routing (Julia-1).

Julia-1 (SupersonicLabs, Apache-2.0) is a 144M-parameter finite-choice
decision model, not a generative LLM. It maps ``state + question + options``
to one ``choice`` / ordered ``score`` / Boolean ``noul`` answer and runs on
CPU (~550 MB FP32) with an ONNX/WebGPU export available.

Zero-config: no environment variables are needed to run. The gate
auto-enables when the tuned checkpoint is present at
``~/.cache/clastos/models/Julia-1-clastos`` (``JULIA_MODEL_PATH`` overrides
the location; ``CLASTOS_JULIA_ENABLED=0`` forces it off). Auto-enable
requires the *tuned* checkpoint specifically — the base weights score 41.7%
on ClastOS router labels and must never gate traffic unattended.

This module is the ClastOS wrapper. It answers two questions per turn:

1. ``domain`` (choice, 6 options): which agent tool domain handles this?
2. ``needs_llm`` (noul): does the request need generative reasoning, or is
   it routine orchestration over known nodes?

Design rules (see also ``agent/router.py``):

- Lazy. Nothing imports torch or the ``julia`` package until an engine is
  actually requested. When disabled or unavailable every function degrades
  to ``available: False`` and the caller falls through to the LLM router.
  These functions never raise for missing weights/packages.
- The deterministic resolver cascade (``measurement_resolver``) and the
  approval queue stay authoritative. Julia narrows and orders; it never
  writes, approves, or computes petrophysics.
- Probabilities are raw softmax values, not calibrated certainty. Thresholds
  below are env-overridable and must be re-evaluated on ClastOS's own router
  labels before trusting them in production.
- Calibration status (2026-09-28, live weights): ``tests/test_julia_gate.py``
  covers the mechanism with mocks. ``tests/test_julia_calibration.py`` scores
  the real model on 24 labeled router cases against a 75% bar. Zero-shot
  Julia-1 measured 41.7% (unfamiliar admin/sop/chat requests collapse to one
  label at p≈0.99) — NOT safe as a domain router.
- Fix: ``scripts/generate_julia_router_data.py`` deterministically generates
  ~1600 typed-decision rows grounded in these exact criteria/question texts;
  ``scripts/train_julia_router_head.py`` fine-tunes only the 3.7M-param
  decision head (encoder frozen) on CPU in minutes. The tuned checkpoint
  (``Julia-1-clastos``) scores 100% held-out valid and 91.7% on the
  independent calibration set. Point ``JULIA_MODEL_PATH`` at the tuned
  checkpoint, not the base weights, before enabling the gate.
"""
from __future__ import annotations

import logging
import os
import threading
import time as _time
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

VALID_DOMAINS = ("sop", "petrophysics", "data", "canvas", "admin", "chat")

DOMAIN_CRITERIA: dict[str, str] = {
    "sop": "Invoking, previewing, or executing a slash-command SOP or user-node capability",
    "petrophysics": "Petrophysical computation: VShale, porosity, saturation, crossplots, histograms, mineralogy",
    "data": "Data exploration: listing wells/datasets/curves, reading curve values, PWLS catalog, importing LAS files",
    "canvas": "Canvas management: creating, updating, deleting canvases",
    "admin": "Data management: opening/closing projects, renaming/deleting wells/curves/datasets, vault, zones, settings",
    "chat": "General conversation: greetings, help, or anything not covered above",
}

DOMAIN_INSTRUCTIONS = "Which assistant domain handles this request?"

NEEDS_LLM_FALSE = "Routine orchestration: open, plot, list, load, or preview with known arguments"
NEEDS_LLM_TRUE = "Needs generative reasoning: ambiguous, novel, multi-step, why/explain, or conflicting request"
NEEDS_LLM_INSTRUCTIONS = "Does this request need a generative language model, or is it routine orchestration?"


def _env_float(name: str, default: float) -> float:
    try:
        return float(os.environ.get(name, default))
    except (TypeError, ValueError):
        return default


TUNED_DIR_NAME = "Julia-1-clastos"
BASE_DIR_NAME = "Julia-1"
CHECKPOINT_FILE = "model.safetensors"


def _cache_root() -> Path:
    return Path.home() / ".cache" / "clastos" / "models"


def _is_checkpoint(path: str | Path) -> bool:
    try:
        return (Path(path) / CHECKPOINT_FILE).is_file()
    except (OSError, ValueError):
        return False


def resolve_model_path() -> str:
    """Locate a loadable checkpoint without any configuration.

    Order: explicit ``JULIA_MODEL_PATH`` → tuned checkpoint in the user
    cache → base weights in the user cache. Returns ``""`` when nothing is
    present (caller reports unavailable; never raises).
    """
    explicit = (os.environ.get("JULIA_MODEL_PATH") or "").strip()
    if explicit:
        return explicit
    tuned = _cache_root() / TUNED_DIR_NAME
    if _is_checkpoint(tuned):
        return str(tuned)
    base = _cache_root() / BASE_DIR_NAME
    if _is_checkpoint(base):
        return str(base)
    return ""


def _tuned_checkpoint_present() -> bool:
    return _is_checkpoint(_cache_root() / TUNED_DIR_NAME)


def is_enabled() -> bool:
    """Gate switch. Explicit ``CLASTOS_JULIA_ENABLED`` always wins; unset
    auto-enables only when the *tuned* checkpoint is cached (base weights
    alone stay off — 41.7% zero-shot calibration is unsafe for routing)."""
    raw = (os.environ.get("CLASTOS_JULIA_ENABLED") or "").strip().lower()
    if raw in {"1", "true", "yes", "on"}:
        return True
    if raw in {"0", "false", "no", "off"}:
        return False
    return _tuned_checkpoint_present()


def julia_status() -> dict[str, Any]:
    """Report availability without importing torch or loading weights."""
    path = resolve_model_path()
    if not is_enabled():
        reason = ("Gate disabled (CLASTOS_JULIA_ENABLED=0)."
                  if (os.environ.get("CLASTOS_JULIA_ENABLED") or "").strip()
                  else "Tuned checkpoint not cached; run scripts/train_julia_router_head.py.")
        return {"available": False, "enabled": False, "auto": True,
                "backend": "julia-1", "model_path": path, "reason": reason}
    if not path:
        return {"available": False, "enabled": True, "auto": False,
                "backend": "julia-1", "model_path": "",
                "reason": "JULIA_MODEL_PATH points nowhere and no cached checkpoint found."}
    try:
        import julia  # noqa: F401
    except Exception as exc:
        return {"available": False, "enabled": True, "auto": False,
                "backend": "julia-1", "model_path": path,
                "reason": f"julia package not installed: {exc}"}
    tuned = _tuned_checkpoint_present()
    return {"available": True, "enabled": True, "auto": not (os.environ.get("CLASTOS_JULIA_ENABLED") or "").strip(),
            "backend": "julia-1", "model_path": path,
            "device": os.environ.get("JULIA_DEVICE", "cpu"),
            "tuned": tuned or Path(path).name == TUNED_DIR_NAME}


_engine: Any = None
_engine_lock = threading.Lock()


def _get_engine() -> Any:
    """Load once and keep resident between requests (see model-card guidance)."""
    global _engine
    if _engine is None:
        with _engine_lock:
            if _engine is None:
                from julia import load_model

                path = resolve_model_path()
                if not path:
                    raise ValueError("No Julia checkpoint cached; cannot load engine.")
                _engine = load_model(
                    path,
                    device=os.environ.get("JULIA_DEVICE", "cpu"),
                    strict_encoding=True,
                    max_length=1024,
                    head_length=512,
                )
    return _engine


def _parse_routing(answers: dict[str, Any]) -> dict[str, Any] | None:
    domain_answer = (answers or {}).get("domain") or {}
    llm_answer = (answers or {}).get("needs_llm") or {}
    domain = domain_answer.get("choice")
    if domain not in VALID_DOMAINS:
        return None
    probs = domain_answer.get("probabilities") or {}
    try:
        domain_prob = float(domain_answer.get("max_probability", probs.get(domain, 0.0)))
    except (TypeError, ValueError):
        domain_prob = 0.0
    try:
        needs_llm_prob = float(llm_answer.get("noul", (llm_answer.get("probabilities") or {}).get("true", 0.0)))
    except (TypeError, ValueError):
        needs_llm_prob = 1.0
    return {"domain": domain, "domain_prob": domain_prob,
            "needs_llm": needs_llm_prob >= 0.5, "needs_llm_prob": needs_llm_prob}


def predict_routing(state: str) -> dict[str, Any]:
    """Run the Julia gate. Never raises: failures return ``available: False``."""
    status = julia_status()
    if not status["available"]:
        return {"available": False, "reason": status.get("reason", "unavailable")}
    started = _time.perf_counter()
    try:
        engine = _get_engine()
        result = engine.predict(
            state=state,
            questions={
                "domain": {
                    "type": "choice",
                    "instructions": DOMAIN_INSTRUCTIONS,
                    "criteria": DOMAIN_CRITERIA,
                },
                "needs_llm": {
                    "type": "noul",
                    "instructions": NEEDS_LLM_INSTRUCTIONS,
                    "criteria": {"false": NEEDS_LLM_FALSE, "true": NEEDS_LLM_TRUE},
                },
            },
        )
        parsed = _parse_routing((result or {}).get("answers", {}))
        if parsed is None:
            return {"available": False, "reason": "Julia returned no valid domain."}
        parsed["predict_ms"] = (_time.perf_counter() - started) * 1000.0
        return {"available": True, **parsed}
    except Exception as exc:
        logger.warning("Julia gate inference failed, falling through to LLM router", exc_info=True)
        return {"available": False, "reason": str(exc)}


def prewarm_julia_gate() -> bool:
    """Start loading the engine on a daemon thread. No-op unless enabled.

    Call on project open (alongside coverage backfill) so the first chat
    turn hits a warm engine instead of paying the ~550 MB load inline.
    Returns True when a warmup thread was started. Never raises.
    """
    if not is_enabled() or _engine is not None:
        return False

    def _load() -> None:
        try:
            _get_engine()
        except Exception:
            logger.debug("Julia prewarm failed; first turn will fall through", exc_info=True)

    try:
        thread = threading.Thread(target=_load, name="julia-prewarm", daemon=True)
        thread.start()
        return True
    except Exception:
        logger.debug("Could not start Julia prewarm thread", exc_info=True)
        return False


def gate_decision(domain_prob: float, needs_llm_prob: float) -> dict[str, Any]:
    """Map Julia confidences to a routing mode (pure function).

    - ``routine``: confident domain + routine orchestration. Safe to serve
      without the main LLM turn (Phase 2 direct dispatch; not yet wired —
      callers should still run the LLM turn until that lands).
    - ``assisted``: run the LLM turn with Julia-narrowed domain tools.
    - ``llm``: low confidence — full toolset LLM turn.
    """
    routine_confidence = _env_float("JULIA_ROUTINE_CONFIDENCE", 0.8)
    min_domain_prob = _env_float("JULIA_MIN_DOMAIN_PROB", 0.5)
    if domain_prob >= routine_confidence and needs_llm_prob < 0.5:
        mode = "routine"
    elif domain_prob >= min_domain_prob:
        mode = "assisted"
    else:
        mode = "llm"
    return {"mode": mode, "routine_confidence": routine_confidence,
            "min_domain_prob": min_domain_prob}
