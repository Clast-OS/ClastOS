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


@pytest.mark.asyncio
async def test_classify_intent_routes_crossplot_request_to_petrophysics():
    with patch("agent.router.build_model", side_effect=RuntimeError("should not call model")):
        result = await classify_intent("add a NPHI vs RHOB crossplot for well L05-07", PROFILE)
    assert result == "petrophysics"


@pytest.mark.asyncio
async def test_classify_intent_routes_curve_pair_plot_request_to_petrophysics():
    with patch("agent.router.build_model", side_effect=RuntimeError("should not call model")):
        result = await classify_intent("add a NPHI vs RHOB for well L05-07", PROFILE)
    assert result == "petrophysics"


@pytest.mark.asyncio
async def test_classify_intent_routes_folder_load_to_data_without_model():
    with patch("agent.router.build_model", side_effect=RuntimeError("should not call model")):
        assert await classify_intent("load las files in folder", PROFILE) == "data"
        assert await classify_intent("dry-run the data folder, one line per file", PROFILE) == "data"
        assert await classify_intent("vault the DLIS files without committing", PROFILE) == "data"
