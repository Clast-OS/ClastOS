from typing import Any

from .canvas import get_canvas_tools
from .catalog import get_catalog_tools
from .crossplot import get_crossplot_tools
from .curves import get_curve_tools
from .import_las import get_import_tools
from .inventory import get_inventory_tools
from .metadata import get_metadata_tools
from .petrophysics import get_petrophysics_tools
from .project import get_project_tools
from .ui_actions import get_ui_action_tools
from .vault import get_vault_tools
from .workflow import get_workflow_tools
from .zones import get_zone_tools


def get_tools() -> list[Any]:
    return [
        *get_project_tools(), *get_inventory_tools(), *get_curve_tools(), *get_zone_tools(),
        *get_catalog_tools(), *get_crossplot_tools(), *get_canvas_tools(), *get_vault_tools(),
        *get_import_tools(), *get_metadata_tools(), *get_ui_action_tools(),
        *get_workflow_tools(), *get_petrophysics_tools(),
    ]
