import os
import sys
import threading
import types
from pathlib import Path
from unittest.mock import patch

import pytest

import services.julia_decision as julia_decision
from agent.router import classify_intent, classify_intent_with_gate, get_last_gate

PROFILE = {"provider_kind": "openai", "model": "gpt-4o-mini", "api_key": "sk-test"}

ROUTINE = {
    "available": True,
    "domain": "petrophysics",
    "domain_prob": 0.94,
    "needs_llm": False,
    "needs_llm_prob": 0.12,
}


@pytest.fixture(autouse=True)
def _reset_julia_singleton(monkeypatch, tmp_path):
    monkeypatch.setattr(julia_decision, "_engine", None)
    monkeypatch.delenv("CLASTOS_JULIA_ENABLED", raising=False)
    monkeypatch.delenv("JULIA_MODEL_PATH", raising=False)
    # Isolate the user cache so this machine's real weights never leak in.
    monkeypatch.setenv("HOME", str(tmp_path))
    for var in ("JULIA_ROUTINE_CONFIDENCE", "JULIA_MIN_DOMAIN_PROB"):
        monkeypatch.delenv(var, raising=False)
    yield
    monkeypatch.setattr(julia_decision, "_engine", None)


def _enable(monkeypatch):
    monkeypatch.setenv("CLASTOS_JULIA_ENABLED", "1")


def _cache(monkeypatch, name: str) -> str:
    path = Path(os.environ["HOME"]) / ".cache" / "clastos" / "models" / name
    path.mkdir(parents=True)
    (path / "model.safetensors").write_bytes(b"fake")
    return str(path)


def _fake_julia_engine(monkeypatch, answers):
    monkeypatch.setenv("JULIA_MODEL_PATH", "/fake/Julia-1-clastos")

    class FakeEngine:
        def predict(self, state=None, questions=None):
            assert "domain" in questions and "needs_llm" in questions
            return {"answers": answers}

    mod = types.ModuleType("julia")
    mod.load_model = lambda *args, **kwargs: FakeEngine()
    monkeypatch.setitem(sys.modules, "julia", mod)


def test_auto_enable_with_tuned_checkpoint(monkeypatch):
    tuned = _cache(monkeypatch, "Julia-1-clastos")
    assert julia_decision.is_enabled() is True
    assert julia_decision.resolve_model_path() == tuned
    status = julia_decision.julia_status()
    assert status["enabled"] is True and status["model_path"] == tuned
    assert status["tuned"] is True


def test_base_weights_alone_stay_off(monkeypatch):
    base = _cache(monkeypatch, "Julia-1")
    assert julia_decision.is_enabled() is False
    assert julia_decision.resolve_model_path() == base
    assert julia_decision.predict_routing("hello")["available"] is False


def test_explicit_disable_wins_over_cached_checkpoint(monkeypatch):
    _cache(monkeypatch, "Julia-1-clastos")
    monkeypatch.setenv("CLASTOS_JULIA_ENABLED", "0")
    assert julia_decision.is_enabled() is False
    assert julia_decision.predict_routing("hello")["available"] is False


def test_explicit_enable_without_weights_reports_plainly(monkeypatch):
    _enable(monkeypatch)
    assert julia_decision.is_enabled() is True
    assert julia_decision.resolve_model_path() == ""
    result = julia_decision.predict_routing("hello")
    assert result["available"] is False


def test_explicit_model_path_is_honored(monkeypatch):
    monkeypatch.setenv("JULIA_MODEL_PATH", "/elsewhere/model")
    assert julia_decision.resolve_model_path() == "/elsewhere/model"


def test_status_disabled_by_default():
    status = julia_decision.julia_status()
    assert status["available"] is False
    assert status["enabled"] is False


def test_predict_routing_disabled_never_loads():
    with patch("services.julia_decision._get_engine",
               side_effect=RuntimeError("must not load")):
        result = julia_decision.predict_routing("hello")
    assert result["available"] is False


def test_predict_routing_success(monkeypatch):
    _enable(monkeypatch)
    _fake_julia_engine(monkeypatch, {
        "domain": {"choice": "petrophysics",
                   "probabilities": {"petrophysics": 0.94}, "max_probability": 0.94},
        "needs_llm": {"noul": 0.12, "probabilities": {"false": 0.88, "true": 0.12}},
    })
    result = julia_decision.predict_routing("add a NPHI vs RHOB crossplot")
    assert result["available"] is True
    assert result["domain"] == "petrophysics"
    assert result["domain_prob"] == pytest.approx(0.94)
    assert result["needs_llm"] is False


def test_predict_routing_engine_failure_is_unavailable(monkeypatch):
    _enable(monkeypatch)
    monkeypatch.setenv("JULIA_MODEL_PATH", "/fake/Julia-1-clastos")
    mod = types.ModuleType("julia")
    mod.load_model = lambda *args, **kwargs: (_ for _ in ()).throw(RuntimeError("GPU down"))
    monkeypatch.setitem(sys.modules, "julia", mod)
    result = julia_decision.predict_routing("hello")
    assert result["available"] is False


def test_predict_routing_rejects_unknown_domain(monkeypatch):
    _enable(monkeypatch)
    _fake_julia_engine(monkeypatch, {
        "domain": {"choice": "astrology", "max_probability": 0.99},
        "needs_llm": {"noul": 0.1},
    })
    assert julia_decision.predict_routing("hello")["available"] is False


def test_predict_routing_reports_latency(monkeypatch):
    _enable(monkeypatch)
    _fake_julia_engine(monkeypatch, {
        "domain": {"choice": "chat",
                   "probabilities": {"chat": 0.9}, "max_probability": 0.9},
        "needs_llm": {"noul": 0.8},
    })
    result = julia_decision.predict_routing("hello")
    assert result["available"] is True
    assert result["predict_ms"] >= 0.0


def test_gate_decision_modes():
    assert julia_decision.gate_decision(0.94, 0.12)["mode"] == "routine"
    assert julia_decision.gate_decision(0.94, 0.9)["mode"] == "assisted"
    assert julia_decision.gate_decision(0.6, 0.1)["mode"] == "assisted"
    assert julia_decision.gate_decision(0.2, 0.1)["mode"] == "llm"


def test_prewarm_noop_when_disabled(monkeypatch):
    assert julia_decision.prewarm_julia_gate() is False
    assert julia_decision._engine is None


def test_prewarm_loads_engine_in_background(monkeypatch):
    _enable(monkeypatch)
    monkeypatch.setenv("JULIA_MODEL_PATH", "/fake/Julia-1-clastos")
    loaded = threading.Event()

    class SlowEngine:
        def predict(self, state=None, questions=None):  # pragma: no cover
            return {}

    mod = types.ModuleType("julia")

    def _load(*args, **kwargs):
        loaded.set()
        return SlowEngine()

    mod.load_model = _load
    monkeypatch.setitem(sys.modules, "julia", mod)
    assert julia_decision.prewarm_julia_gate() is True
    assert loaded.wait(timeout=5)
    assert julia_decision._engine is not None
    # Second call is a no-op once resident.
    assert julia_decision.prewarm_julia_gate() is False
    assert julia_decision.gate_decision(0.94, 0.12)["mode"] == "routine"
    assert julia_decision.gate_decision(0.94, 0.9)["mode"] == "assisted"
    assert julia_decision.gate_decision(0.6, 0.1)["mode"] == "assisted"
    assert julia_decision.gate_decision(0.2, 0.1)["mode"] == "llm"


def test_gate_decision_thresholds_env_overridable(monkeypatch):
    monkeypatch.setenv("JULIA_ROUTINE_CONFIDENCE", "0.99")
    assert julia_decision.gate_decision(0.94, 0.12)["mode"] == "assisted"


@pytest.mark.asyncio
async def test_classify_uses_julia_before_llm(monkeypatch):
    _enable(monkeypatch)
    with patch("agent.router.predict_routing", return_value=dict(ROUTINE)), \
         patch("agent.router.build_model", side_effect=RuntimeError("should not call model")):
        domain, gate = await classify_intent_with_gate("show me something odd", PROFILE)
    assert domain == "petrophysics"
    assert gate["source"] == "julia"
    assert gate["mode"] == "routine"
    assert gate["needs_llm"] is False


@pytest.mark.asyncio
async def test_classify_julia_low_confidence_falls_through(monkeypatch):
    _enable(monkeypatch)
    weak = dict(ROUTINE, domain_prob=0.2)
    with patch("agent.router.predict_routing", return_value=weak), \
         patch("agent.router.build_model", side_effect=RuntimeError("API down")):
        assert await classify_intent("show me something odd", PROFILE) == ""


@pytest.mark.asyncio
async def test_classify_julia_disabled_falls_through():
    with patch("agent.router.build_model", side_effect=RuntimeError("API down")):
        assert await classify_intent("show me something odd", PROFILE) == ""


@pytest.mark.asyncio
async def test_last_gate_records_keyword_source():
    assert await classify_intent("load las files in folder", PROFILE) == "data"
    assert get_last_gate()["source"] == "keyword"
