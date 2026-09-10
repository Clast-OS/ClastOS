from __future__ import annotations

import logging

from .http_json import AgentHttpError

logger = logging.getLogger(__name__)


def provider_error_text(exc: Exception) -> str:
    status = exc.status if isinstance(exc, AgentHttpError) else None
    detail = str(exc).strip()
    lower = detail.lower()

    category = "unknown"
    msg = detail or "The provider request failed."

    if status == 401 or "unauthorized" in lower or "authentication" in lower:
        category = "auth"
        msg = "Authentication failed. Check the API key for this profile."
    elif status == 403 or "forbidden" in lower:
        category = "auth"
        msg = "Access forbidden. The API key may not have permission for this model."
    elif status == 404 or "not found" in lower:
        category = "config"
        msg = "Provider endpoint not found. Check the Base URL and model name."
    elif status == 400 or "bad request" in lower:
        category = "config"
        base = "The provider rejected the request. Check that this profile has a valid saved model and provider settings."
        msg = base if not detail or lower == "bad request" else f"{base} Details: {detail}"
    elif status in (413,) or "payload" in lower and "large" in lower:
        category = "config"
        msg = "The request was too large. Try a shorter conversation or text input."
    elif status == 429 or "too many requests" in lower or "rate limit" in lower:
        category = "rate_limit"
        base = "Provider is rate limiting. Wait and try again, or switch profiles."
        msg = base if not detail or lower == "too many requests" else f"{base} Details: {detail}"
    elif status in (500, 502, 503) or "server error" in lower:
        category = "server"
        msg = "The provider returned a server error. This is usually temporary."
    elif "connection refused" in lower or "connection reset" in lower:
        category = "network"
        msg = "Could not reach the provider. Make sure it is running and the URL is correct."
    elif "timeout" in lower or "timed out" in lower:
        category = "network"
        msg = "The provider request timed out. Try again in a moment."
    elif "recursion limit" in lower or "model retry" in lower:
        category = "agent"
        msg = "The agent got stuck in a loop. This usually means the workflow needs correction."
    elif "ssl" in lower or "certificate" in lower:
        category = "network"
        msg = "SSL certificate verification failed. Check the provider URL or network setup."
    elif "dns" in lower or "name resolution" in lower:
        category = "network"
        msg = "Could not resolve the provider hostname. Check the URL and network connection."

    logger.warning("Agent error [category=%s] status=%s detail=%s", category, status, detail[:200])
    return msg
