import asyncio
import contextvars
import logging
import re
from typing import Any

from pydantic_ai import Agent

from services.julia_decision import VALID_DOMAINS, gate_decision, predict_routing

from .model_factory import build_model
from .router_history import follow_up_domain

logger = logging.getLogger(__name__)
_ZONE_TOKENS = ("zonation", "zone dataset", "zone datasets")
_LOAD_RE = re.compile(r"\b(loads?|loading|imports?|importing|vault|las|dlis|dry[\s-]*runs?)\b")
_PLOT_TOKENS = ("crossplot", "cross plot", "histogram")
_CURVE_PAIR_TOKENS = ("nphi", "rhob", "neu", "den", "dt", "gr", "rt", "rdep")

_ROUTER_PROMPT = """You are a router for a petrophysics AI assistant.
Classify the user's intent into exactly one domain:

sop — Standard Operating Procedure: invoking, previewing, or executing a
      slash-command SOP or user-node capability
petrophysics — Petrophysical computation: VShale, porosity, saturation,
               crossplots, histograms, mineralogy, or any petrophysical property
data — Data exploration: listing wells/datasets/curves, reading curve values,
       browsing the PWLS catalog, learning aliases, importing LAS files
canvas — Canvas management: creating, updating, deleting canvases
admin — Data management: opening/closing projects, renaming/deleting
        wells/curves/datasets, vault, zones, settings, UI navigation
chat — General conversation: greetings, help, what-you-can-do questions,
       or anything not covered above

Consider the full conversation context from the history, not just the
latest message. Reply with exactly one word and nothing else."""

# Last routing verdict for this async context (logging/telemetry only).
# Set by classify_intent_with_gate; read by runtime._route_turn.
_last_gate: contextvars.ContextVar[dict[str, Any]] = contextvars.ContextVar(
    "julia_last_gate", default={}
)


def get_last_gate() -> dict[str, Any]:
    """Return the most recent routing verdict (source, mode, confidences)."""
    return dict(_last_gate.get() or {})


def _keyword_domain(message: str) -> str:
    text = " ".join((message or "").lower().split())
    if any(token in text for token in _ZONE_TOKENS):
        return "admin"
    if any(token in text for token in _PLOT_TOKENS):
        return "petrophysics"
    if " vs " in f" {text} " and any(token in text for token in _CURVE_PAIR_TOKENS):
        return "petrophysics"
    if _LOAD_RE.search(text):
        return "data"
    return ""


def _history_lines(history: list | None) -> list[str]:
    lines = []
    for msg in history or []:
        for p in getattr(msg, "parts", []):
            pk = getattr(p, "part_kind", "")
            if pk == "user-prompt":
                lines.append(f"  user: {getattr(p, 'content', '')[:200]}")
            elif pk == "text":
                lines.append(f"  assistant: {getattr(p, 'content', '')[:200]}")
            elif pk == "tool-call":
                lines.append(f"  assistant: [called {getattr(p, 'tool_name', '?')}]")
    return lines


def _julia_state(message: str, history: list | None) -> str:
    lines = _history_lines(history[-4:] if history else None)
    state = "\n".join(lines + [f"Latest user message: {message}"])
    return state[:4000]


async def classify_intent_with_gate(message: str, profile: dict[str, Any],
                                    history: list | None = None) -> tuple[str, dict[str, Any]]:
    """Classify intent, preferring cheap local verdicts over the LLM router.

    Order: keyword fast-path → follow-up heuristic → Julia-1 local gate
    (opt-in via CLASTOS_JULIA_ENABLED) → LLM fallback. Julia confidences map
    to ``routine`` / ``assisted`` / ``llm`` modes; ``llm`` mode discards the
    guess and falls through so a weak local verdict never misroutes.
    """
    if domain := _keyword_domain(message):
        gate = {"source": "keyword", "domain": domain, "mode": "routine"}
        _last_gate.set(gate)
        return domain, gate
    if domain := follow_up_domain(message, history):
        gate = {"source": "follow_up", "domain": domain, "mode": "routine"}
        _last_gate.set(gate)
        return domain, gate
    julia = await asyncio.to_thread(predict_routing, _julia_state(message, history))
    if julia.get("available"):
        decision = gate_decision(julia["domain_prob"], julia["needs_llm_prob"])
        gate = {"source": "julia", **julia, **decision}
        if decision["mode"] != "llm":
            _last_gate.set(gate)
            return julia["domain"], gate
        _last_gate.set({**gate, "fell_through": True})
    prompt = _ROUTER_PROMPT
    if history:
        lines = ["\nConversation history:", *_history_lines(history), f"\nLatest user message: {message}"]
        prompt = _ROUTER_PROMPT + "".join(lines)
    try:
        agent = Agent(build_model(profile), system_prompt=prompt)
        result = await agent.run(message)
        domain = (result.output or "").strip().lower()
        valid = set(VALID_DOMAINS)
        domain = domain if domain in valid else ""
        gate = {"source": "llm", "domain": domain, "mode": "assisted" if domain else "llm"}
        _last_gate.set(gate)
        return domain, gate
    except Exception:
        logger.warning("Router classification failed, using full tool set", exc_info=True)
        gate = {"source": "error", "domain": "", "mode": "llm"}
        _last_gate.set(gate)
        return "", gate


async def classify_intent(message: str, profile: dict[str, Any],
                          history: list | None = None) -> str:
    domain, _ = await classify_intent_with_gate(message, profile, history)
    return domain
