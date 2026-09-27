from typing import Any, Callable

from .archive import get_archive_tools
from .canvas import get_canvas_tools
from .canvas_plot import get_canvas_plot_tools
from .catalog import get_catalog_tools
from .crossplot import get_crossplot_tools
from .curves import get_curve_tools
from .dlis import get_dlis_inventory_tools, get_dlis_parse_tools, get_dlis_tools
from .histogram import get_histogram_tools
from .import_las import get_import_tools
from .intents import get_intent_tools
from .inventory import get_inventory_tools
from .metadata import get_metadata_tools
from .ocr import get_ocr_tools
from .ontology import get_ontology_tools
from .inventory_probe import get_inventory_probe_tools
from .inventory_recommendations import get_inventory_recommendation_tools
from .inventory_briefing import get_inventory_briefing_tools
from .measurement_matrix import get_measurement_matrix_tools
from .project import get_project_tools
from .skills import get_skill_tools
from .sops import get_sop_tools
from .ui_actions import get_ui_action_tools
from .vault import get_vault_tools
from .well_inventory import get_well_inventory_tools
from .zones import get_zone_tools

_DOMAIN_GROUPS: dict[str, list[Callable[[], list[Any]]]] = {
    "sop": [get_sop_tools, get_inventory_tools, get_curve_tools],
    "petrophysics": [get_sop_tools, get_crossplot_tools, get_histogram_tools],
    "data": [get_inventory_tools, get_curve_tools, get_catalog_tools, get_import_tools, get_dlis_inventory_tools, get_dlis_parse_tools, get_sop_tools, get_skill_tools, get_archive_tools, get_ocr_tools, get_inventory_probe_tools, get_inventory_recommendation_tools, get_inventory_briefing_tools, get_measurement_matrix_tools, get_well_inventory_tools, get_intent_tools, get_ontology_tools],
    "canvas": [get_canvas_tools, get_canvas_plot_tools],
    "admin": [get_project_tools, get_vault_tools, get_metadata_tools, get_zone_tools, get_ui_action_tools],
    "chat": [get_inventory_tools, get_dlis_inventory_tools, get_sop_tools, get_skill_tools, get_intent_tools, get_ontology_tools],
}


def get_tools() -> list[Any]:
    return [
        *get_project_tools(), *get_inventory_tools(), *get_curve_tools(), *get_zone_tools(),
        *get_catalog_tools(), *get_crossplot_tools(), *get_histogram_tools(), *get_canvas_tools(), *get_canvas_plot_tools(), *get_vault_tools(),
        *get_import_tools(), *get_dlis_tools(), *get_metadata_tools(), *get_ui_action_tools(),
        *get_sop_tools(), *get_skill_tools(), *get_archive_tools(), *get_ocr_tools(), *get_inventory_probe_tools(), *get_inventory_recommendation_tools(), *get_inventory_briefing_tools(), *get_measurement_matrix_tools(), *get_well_inventory_tools(), *get_intent_tools(), *get_ontology_tools(),
    ]


def get_tools_for_domain(domain: str) -> list[Any]:
    collectors = _DOMAIN_GROUPS.get(domain)
    if not collectors:
        return get_tools()
    result: list[Any] = []
    for fn in collectors:
        result.extend(fn())
    return result
