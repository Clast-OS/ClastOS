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


@pytest.mark.asyncio
async def test_classify_intent_keeps_crossplot_follow_up_in_petrophysics():
    history = [
        _msg("user-prompt", "create a rhob vs nphi crossplot for well L05-07"),
        _msg("text", "Prepared RHOB vs NPHI for 1 well. This crossplot stays active for follow-up edits."),
    ]
    with patch("agent.router.build_model", side_effect=RuntimeError("should not call model")):
        result = await classify_intent("add rhob-nphi for well L05-06 in the same crossplot", PROFILE, history)
    assert result == "petrophysics"


@pytest.mark.asyncio
async def test_classify_intent_keeps_crossplot_dataset_follow_up_in_petrophysics():
    history = [
        _msg("user-prompt", "add a NPHI vs RHOB crossplot for well L05-07"),
        _msg("text", "Which dataset should I use?"),
    ]
    with patch("agent.router.build_model", side_effect=RuntimeError("should not call model")):
        result = await classify_intent("use the dataset with that curves", PROFILE, history)
    assert result == "petrophysics"
