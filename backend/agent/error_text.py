from __future__ import annotations

from .http_json import AgentHttpError


def provider_error_text(exc: Exception) -> str:
    status = exc.status if isinstance(exc, AgentHttpError) else None
    detail = str(exc).strip()
    lower = detail.lower()
    if status == 400 or "bad request" in lower:
        msg = "The provider rejected the request. Check that this profile has a valid saved model and provider settings."
        return msg if not detail or detail.lower() == "bad request" else f"{msg} Details: {detail}"
    if status == 429 or "too many requests" in lower or "rate limit" in lower:
        msg = "The provider is rate limiting this profile. Wait a moment and try again, or switch models/providers."
        return msg if not detail or detail.lower() == "too many requests" else f"{msg} Details: {detail}"
    if status == 401 or "unauthorized" in lower or "authentication" in lower:
        return "Authentication failed. Check the API key for this provider."
    if status == 404 or "not found" in lower:
        return "Provider endpoint not found. Check the Base URL and model."
    if "connection refused" in lower:
        return "Could not reach the provider. Make sure it is running and reachable."
    if "timeout" in lower:
        return "The provider request timed out. Try again in a moment."
    if "recursion limit" in lower:
        return "The agent got stuck retrying the same plan. This usually means the workflow spec needs to be corrected before trying again."
    return detail or "The provider request failed."
