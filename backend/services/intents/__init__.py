"""Inventory intents: user-authored scope filters for archive inventory and load.

An intent narrows *what* the agent looks at. It never runs the work — that
stays with skills and SOPs. The split exists because the two failure modes are
different: a wrong order wastes time, while a wrong scope writes the wrong
data.
"""
from .compile import compile_intent
from .models import IntentSpec, TargetSpec, parse_intent
from .paths import (
    INTENT_DIRNAME,
    INTENT_SUFFIX,
    active_intent_path,
    library_roots,
    project_intents_path,
    read_active_intent_id,
    seed_intents_path,
    write_active_intent_id,
)
from .registry import (
    get_intent,
    get_intent_spec,
    intent_summaries,
    list_intents,
    list_invalid_intents,
    save_intent,
)
from .vocabulary import archive_measurements, curated_measurements, vocabulary
from .run import (
    activate_intent,
    active_intent_summary,
    execute_intent,
    preview_intent,
    preview_spec,
)

__all__ = [
    "INTENT_DIRNAME",
    "INTENT_SUFFIX",
    "IntentSpec",
    "TargetSpec",
    "activate_intent",
    "archive_measurements",
    "active_intent_summary",
    "active_intent_path",
    "compile_intent",
    "curated_measurements",
    "execute_intent",
    "get_intent",
    "get_intent_spec",
    "intent_summaries",
    "library_roots",
    "list_intents",
    "list_invalid_intents",
    "parse_intent",
    "preview_intent",
    "preview_spec",
    "project_intents_path",
    "read_active_intent_id",
    "save_intent",
    "seed_intents_path",
    "vocabulary",
    "write_active_intent_id",
]
