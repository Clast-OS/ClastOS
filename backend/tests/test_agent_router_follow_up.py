from types import SimpleNamespace
from unittest.mock import patch

import pytest

from agent.router import classify_intent

PROFILE = {"provider_kind": "openai", "model": "gpt-4o-mini", "api_key": "sk-test"}


def _msg(part_kind: str, content: str):
    return SimpleNamespace(parts=[SimpleNamespace(part_kind=part_kind, content=content)])


@pytest.mark.asyncio
async def test_classify_intent_keeps_zone_naming_follow_up_in_admin():
    history = [
        _msg("user-prompt", "create a zonation dataset with a zone covering the current plotted interval"),
        _msg("text", "I can create it. What would you like to name this new zone dataset?"),
    ]
    with patch("agent.router.build_model", side_effect=RuntimeError("should not call model")):
        result = await classify_intent("Test", PROFILE, history)
    assert result == "admin"


@pytest.mark.asyncio
async def test_classify_intent_keeps_zone_interval_follow_up_in_admin():
    history = [
        _msg("user-prompt", "create a zonation dataset with a zone covering the current plotted interval"),
        _msg("text", "Which well and interval should I use?"),
    ]
    with patch("agent.router.build_model", side_effect=RuntimeError("should not call model")):
        result = await classify_intent("well CRAIGs current plotted interval", PROFILE, history)
    assert result == "admin"
