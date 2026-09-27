"""Inventory-intent contract.

An intent is the *filter* between an archive and a load. It answers four
questions, and nothing else:

  what to look for   -> ``targets``   (measurements, log families, doc topics)
  where to look      -> ``sources``   (folder, asset kinds, file formats)
  how strictly       -> ``match`` per target, plus ``constraints``
  what to do about it -> ``action``    (report / stage / load)

Deliberately *not* expressible here: which file wins a duplicate group, which
frame a DLIS run uses, or any ordering of steps. Those belong to skills and
SOPs. An intent narrows scope; it never runs work.

Validation errors are plain English on purpose: the Inventory tab shows them
verbatim next to the field that caused them, and ProductBible D-027 forbids
codes and raw exceptions reaching the user.
"""
from __future__ import annotations

import re
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from services.log_families import list_log_families

TargetKind = Literal["measurement", "log_family", "evidence_topic"]
Action = Literal["report", "stage", "load"]
MatchMode = Literal["all", "any"]

# Document topics the probe layer already recognises. Kept in step with
# ``services.document_probe._CANDIDATE_TERMS`` so an intent can only ask for
# evidence the prober can actually produce.
EVIDENCE_TOPICS: dict[str, str] = {
    "formation_tops": "Formation tops tables",
    "core_data": "Core porosity / permeability / reservoir quality",
    "facies": "Facies and lithology",
    "pressure": "Pressure tests and surveys",
}

_ID_RE = re.compile(r"^[a-z0-9][a-z0-9._-]*$")


class TargetSpec(BaseModel):
    """One thing to look for."""

    model_config = ConfigDict(extra="forbid")

    kind: TargetKind
    codes: list[str] = Field(default_factory=list, min_length=1)
    match: MatchMode = "all"
    label: str = ""

    @field_validator("codes")
    @classmethod
    def _clean_codes(cls, value: list[str]) -> list[str]:
        seen: list[str] = []
        for item in value:
            code = str(item or "").strip()
            if code and code not in seen:
                seen.append(code)
        if not seen:
            raise ValueError("Pick at least one item to look for.")
        return seen


class SourceSpec(BaseModel):
    """Where the archive lives and which files count."""

    model_config = ConfigDict(extra="forbid")

    root: str = ""
    asset_kinds: list[str] = Field(default_factory=list)
    extensions: list[str] = Field(default_factory=list)
    exclude_extensions: list[str] = Field(default_factory=list)

    @field_validator("extensions", "exclude_extensions", mode="before")
    @classmethod
    def _normalise_extensions(cls, value: Any) -> list[str]:
        if value is None:
            return []
        if isinstance(value, str):
            value = [value]
        return [str(item).strip().lower().lstrip(".") for item in value if str(item).strip()]


class ScopeSpec(BaseModel):
    """Which wells the intent applies to."""

    model_config = ConfigDict(extra="forbid")

    wells: list[str] = Field(default_factory=lambda: ["all"])

    @field_validator("wells", mode="before")
    @classmethod
    def _normalise_wells(cls, value: Any) -> list[str]:
        if value is None:
            return ["all"]
        if isinstance(value, str):
            value = [value]
        wells = [str(item).strip() for item in value if str(item).strip()]
        return wells or ["all"]

    def targets_all(self) -> bool:
        return any(w.lower() == "all" for w in self.wells)


class ConstraintSpec(BaseModel):
    """Quality and depth floors a curve must clear to be selected."""

    model_config = ConfigDict(extra="forbid")

    min_valid_pct: float | None = Field(default=None, ge=0, le=100)
    depth_from: float | None = None
    depth_to: float | None = None

    @model_validator(mode="after")
    def _ordered(self) -> "ConstraintSpec":
        if (
            self.depth_from is not None
            and self.depth_to is not None
            and self.depth_to < self.depth_from
        ):
            raise ValueError("The end depth must not be above the start depth.")
        return self


class IntentSpec(BaseModel):
    """A user-authored scope filter for archive inventory and loading."""

    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    description: str = ""
    action: Action = "report"
    on_shortfall: Literal["partial_load", "exclude"] = "partial_load"
    sources: SourceSpec = Field(default_factory=SourceSpec)
    scope: ScopeSpec = Field(default_factory=ScopeSpec)
    targets: list[TargetSpec] = Field(min_length=1)
    constraints: ConstraintSpec = Field(default_factory=ConstraintSpec)

    @field_validator("id")
    @classmethod
    def _valid_id(cls, value: str) -> str:
        candidate = str(value or "").strip()
        if not _ID_RE.match(candidate):
            raise ValueError(
                "The id may only use lowercase letters, digits, dots, dashes, "
                "and underscores, and must start with a letter or digit."
            )
        return candidate

    @field_validator("name")
    @classmethod
    def _valid_name(cls, value: str) -> str:
        candidate = str(value or "").strip()
        if not candidate:
            raise ValueError("Give this intent a name so it is recognisable in the list.")
        return candidate

    @model_validator(mode="after")
    def _cross_field(self) -> "IntentSpec":
        families = {item["id"] for item in list_log_families()}
        for target in self.targets:
            if target.kind == "log_family":
                unknown = [code for code in target.codes if code not in families]
                if unknown:
                    raise ValueError(
                        f"Unknown log {', '.join(unknown)}. Pick from the log families "
                        "ClastOS recognises."
                    )
            if target.kind == "evidence_topic":
                unknown = [code for code in target.codes if code not in EVIDENCE_TOPICS]
                if unknown:
                    raise ValueError(
                        f"Unknown document topic {', '.join(unknown)}. Pick from "
                        f"{', '.join(sorted(EVIDENCE_TOPICS))}."
                    )
        if any(t.kind == "evidence_topic" for t in self.targets) and self.action == "load":
            # Document evidence is text and tables, not curves. Loading it as
            # measurement data would be a category error, so the contract
            # refuses it rather than trusting a convention.
            raise ValueError(
                "Document evidence can be reported or staged, but not loaded. "
                "Loaded data must come from measurement or log-family targets."
            )
        overlap = set(self.sources.extensions) & set(self.sources.exclude_extensions)
        if overlap:
            raise ValueError(
                f"{', '.join(sorted(overlap))} cannot be both included and excluded."
            )
        return self

    def measurement_codes(self) -> list[str]:
        codes: list[str] = []
        for target in self.targets:
            if target.kind == "measurement":
                codes.extend(target.codes)
        return sorted(set(codes))

    def family_ids(self) -> list[str]:
        ids: list[str] = []
        for target in self.targets:
            if target.kind == "log_family":
                ids.extend(target.codes)
        return sorted(set(ids))

    def evidence_topics(self) -> list[str]:
        topics: list[str] = []
        for target in self.targets:
            if target.kind == "evidence_topic":
                topics.extend(target.codes)
        return sorted(set(topics))

    def allows_write(self) -> bool:
        return self.action in ("stage", "load")


def parse_intent(payload: dict[str, Any]) -> IntentSpec:
    """Validate a raw intent document, translating pydantic detail into plain English."""
    try:
        return IntentSpec.model_validate(payload)
    except Exception as exc:  # pydantic ValidationError
        raise ValueError(_plain_english(exc)) from exc


def _plain_english(exc: Exception) -> str:
    errors = getattr(exc, "errors", None)
    if not callable(errors):
        return str(exc)
    messages: list[str] = []
    for error in errors():
        message = _message(error)
        location = _location(error.get("loc", ()))
        messages.append(f"{location}: {message}" if location else message)
    return " ".join(messages) or "This intent could not be read."


def _location(loc) -> str:
    parts = [str(part) for part in loc if part not in ("__root__",)]
    if not parts:
        return ""
    return "targets" if parts[0] == "targets" else ".".join(parts)


def _message(error: dict[str, Any]) -> str:
    """Translate pydantic's structural complaints into product language."""
    kind = str(error.get("type", ""))
    message = str(error.get("msg", "")).removeprefix("Value error, ").strip()
    if kind.startswith("too_short"):
        return "Pick at least one item."
    if kind == "missing":
        return "This field is required."
    if kind == "extra_forbidden":
        return f"{error.get('loc', ('this field',))[-1]} is not a recognised field."
    if kind.startswith("greater_than") or kind.startswith("less_than"):
        return "This value is outside the allowed range."
    if kind == "literal_error":
        expected = str(error.get("ctx", {}).get("expected") or "")
        options = [part for part in re.split(r",\s*|\s+or\s+", expected) if part]
        options = [part.strip().strip("'\"") for part in options]
        return f"Choose one of: {', '.join(options)}." if options else message
    return message or "This value could not be read."
