from .crossplot_read_tools import get_crossplot_read_tools
from .crossplot_ui_tools import get_crossplot_ui_tools


def get_crossplot_tools() -> list:
    return [*get_crossplot_read_tools(), *get_crossplot_ui_tools()]
