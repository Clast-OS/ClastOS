from unittest.mock import patch

import pytest

from agent.router import classify_intent

PROFILE = {"provider_kind": "openai", "model": "gpt-4o-mini", "api_key": "sk-test"}


@pytest.mark.asyncio
async def test_classify_intent_routes_zonation_create_to_admin():
    with patch("agent.router.build_model", side_effect=RuntimeError("should not call model")):
        result = await classify_intent(
            "create a zonation dataset with a zone covering the current plotted interval",
            PROFILE,
        )
    assert result == "admin"


@pytest.mark.asyncio
async def test_classify_intent_routes_zone_dataset_delete_to_admin():
    with patch("agent.router.build_model", side_effect=RuntimeError("should not call model")):
        result = await classify_intent("delete the selected zone dataset", PROFILE)
    assert result == "admin"
