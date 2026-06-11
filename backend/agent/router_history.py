_ZONE_TOKENS = ("zonation", "zone dataset", "zone datasets")
_CROSSPLOT_HISTORY_TOKENS = ("crossplot", "rhob vs nphi", "density neutron")
_CROSSPLOT_MESSAGE_TOKENS = (
    "same crossplot",
    "this crossplot",
    "also plot",
    "add",
    "include",
    "same plot",
    "use the dataset",
    "that dataset",
    "those curves",
    "that curves",
    "dataset with",
)


def follow_up_domain(message: str, history: list | None) -> str:
    text = _normalize(message)
    if not text or "/" in text or len(text) > 120 or len(text.split()) > 12:
        return ""
    recent = _history_text(history)
    if any(token in recent for token in _ZONE_TOKENS):
        return "admin"
    if any(token in recent for token in _CROSSPLOT_HISTORY_TOKENS):
        if any(token in text for token in _CROSSPLOT_MESSAGE_TOKENS) or "well " in text:
            return "petrophysics"
    return ""


def _history_text(history: list | None) -> str:
    parts: list[str] = []
    for msg in history or []:
        for part in getattr(msg, "parts", []):
            if getattr(part, "part_kind", "") in {"user-prompt", "text"}:
                parts.append(getattr(part, "content", ""))
    return _normalize(" ".join(parts))


def _normalize(value: str | None) -> str:
    return " ".join((value or "").lower().split())
