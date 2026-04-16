from typing import Dict, TypedDict, List, Literal

Severity = Literal["blocker", "warning"]

class ReadinessCode(TypedDict):
    code: str
    severity: Severity
    messageTemplate: str
    agentHint: str

CATALOG: Dict[str, ReadinessCode] = {
    "NO_REQUIREMENTS_SET": {
        "code": "NO_REQUIREMENTS_SET",
        "severity": "blocker",
        "messageTemplate": "Connect a node to see what I need, or restore the requirement from Vshale.",
        "agentHint": "Wire a Scope→node edge or call set_scope_selection."
    },
    "REQUIREMENT_UNSATISFIABLE_IN_PROJECT": {
        "code": "REQUIREMENT_UNSATISFIABLE_IN_PROJECT",
        "severity": "blocker",
        "messageTemplate": "No curves in this project have {value} as {axis}. Import data or edit a curve's measurement.",
        "agentHint": "Call list_measurements / /curves; surface to user."
    },
    "NO_WELLS_SELECTED": {
        "code": "NO_WELLS_SELECTED",
        "severity": "blocker",
        "messageTemplate": "Select at least one well.",
        "agentHint": "Seed from universe's matching wells."
    },
    "NO_DATASETS_SELECTED": {
        "code": "NO_DATASETS_SELECTED",
        "severity": "blocker",
        "messageTemplate": "Select at least one dataset.",
        "agentHint": "Seed from universe's matching datasets under selected wells."
    },
    "NO_CURVES_SELECTED": {
        "code": "NO_CURVES_SELECTED",
        "severity": "blocker",
        "messageTemplate": "Select at least one curve.",
        "agentHint": "Seed from universe's matching curves."
    },
    "SELECTED_WELLS_LACK_REQUIREMENT": {
        "code": "SELECTED_WELLS_LACK_REQUIREMENT",
        "severity": "blocker",
        "messageTemplate": "None of the selected wells contain {value}. Pick wells with a ✓ badge.",
        "agentHint": "Filter to matching wells."
    },
    "SELECTED_DATASETS_LACK_REQUIREMENT": {
        "code": "SELECTED_DATASETS_LACK_REQUIREMENT",
        "severity": "blocker",
        "messageTemplate": "None of the selected datasets contain {value}.",
        "agentHint": "Filter to matching datasets."
    },
    "SELECTED_CURVES_LACK_REQUIREMENT": {
        "code": "SELECTED_CURVES_LACK_REQUIREMENT",
        "severity": "blocker",
        "messageTemplate": "None of the selected curves match {value}.",
        "agentHint": "Filter to matching curves."
    },
    "ZONES_REQUESTED_BUT_NO_ZONATION_DATASET": {
        "code": "ZONES_REQUESTED_BUT_NO_ZONATION_DATASET",
        "severity": "blocker",
        "messageTemplate": "Pick a zonation dataset or switch to full interval.",
        "agentHint": "Set mode to full_dataset or pick a zonation dataset."
    },
    "ZONES_REQUESTED_BUT_NONE_SELECTED": {
        "code": "ZONES_REQUESTED_BUT_NONE_SELECTED",
        "severity": "blocker",
        "messageTemplate": "Select at least one zone.",
        "agentHint": "Seed from matching zones."
    },
    "ALL_SELECTED_ZONES_LACK_REQUIREMENT": {
        "code": "ALL_SELECTED_ZONES_LACK_REQUIREMENT",
        "severity": "blocker",
        "messageTemplate": "No selected zones have {value} data. Pick zones with a ✓ badge.",
        "agentHint": "Filter to matching zones."
    },
    "CONTRACT_VERSION_MISMATCH": {
        "code": "CONTRACT_VERSION_MISMATCH",
        "severity": "blocker",
        "messageTemplate": "Internal error: scope output schema invalid. Report this.",
        "agentHint": "Re-fetch + re-emit; escalate if recurs."
    },
    "INTERVAL_DEFAULTED_TO_FULL_DATASET": {
        "code": "INTERVAL_DEFAULTED_TO_FULL_DATASET",
        "severity": "warning",
        "messageTemplate": "Interval defaulted to full dataset — confirm or switch to zones.",
        "agentHint": "Ask user or proceed if default acceptable."
    },
    "SELECTION_INCLUDES_NON_MATCHING_WELLS": {
        "code": "SELECTION_INCLUDES_NON_MATCHING_WELLS",
        "severity": "warning",
        "messageTemplate": "{n} selected well(s) don't contain {value} — they'll be skipped.",
        "agentHint": "Inform / optional auto-filter."
    },
    "SELECTION_INCLUDES_NON_MATCHING_DATASETS": {
        "code": "SELECTION_INCLUDES_NON_MATCHING_DATASETS",
        "severity": "warning",
        "messageTemplate": "{n} selected dataset(s) don't contain {value} — they'll be skipped.",
        "agentHint": "Inform / optional auto-filter."
    },
    "SELECTION_INCLUDES_NON_MATCHING_CURVES": {
        "code": "SELECTION_INCLUDES_NON_MATCHING_CURVES",
        "severity": "warning",
        "messageTemplate": "{n} selected curve(s) don't match {value} — they'll be skipped.",
        "agentHint": "Inform / optional auto-filter."
    },
    "SELECTION_INCLUDES_NON_MATCHING_ZONES": {
        "code": "SELECTION_INCLUDES_NON_MATCHING_ZONES",
        "severity": "warning",
        "messageTemplate": "{n} selected zone(s) lack {value} data — they'll be skipped.",
        "agentHint": "Inform / optional auto-filter."
    },
    "MEASUREMENT_SOURCE_INFERRED": {
        "code": "MEASUREMENT_SOURCE_INFERRED",
        "severity": "warning",
        "messageTemplate": "{n} curve(s) use inferred {value} — consider reviewing in curve properties.",
        "agentHint": "Low-priority nudge."
    },
    "UNIVERSE_STALE": {
        "code": "UNIVERSE_STALE",
        "severity": "warning",
        "messageTemplate": "Project may have changed since the oracle last ran. Refresh to re-check.",
        "agentHint": "Re-invoke scope_oracle."
    }
}
