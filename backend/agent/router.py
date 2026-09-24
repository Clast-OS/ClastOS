import logging
import re
from typing import Any

from pydantic_ai import Agent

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


async def classify_intent(message: str, profile: dict[str, Any],
                          history: list | None = None) -> str:
    if domain := _keyword_domain(message):
        return domain
    if domain := follow_up_domain(message, history):
        return domain
    prompt = _ROUTER_PROMPT
    if history:
        lines = ["\nConversation history:"]
        for msg in history:
            for p in getattr(msg, "parts", []):
                pk = getattr(p, "part_kind", "")
                if pk == "user-prompt":
                    lines.append(f"  user: {getattr(p, 'content', '')[:200]}")
                elif pk == "text":
                    lines.append(f"  assistant: {getattr(p, 'content', '')[:200]}")
                elif pk == "tool-call":
                    lines.append(f"  assistant: [called {getattr(p, 'tool_name', '?')}]")
        lines.append(f"\nLatest user message: {message}")
        prompt = _ROUTER_PROMPT + "".join(lines)
    try:
        agent = Agent(build_model(profile), system_prompt=prompt)
        result = await agent.run(message)
        domain = (result.output or "").strip().lower()
        valid = {"sop", "petrophysics", "data", "canvas", "admin", "chat"}
        return domain if domain in valid else ""
    except Exception:
        logger.warning("Router classification failed, using full tool set", exc_info=True)
        return ""
