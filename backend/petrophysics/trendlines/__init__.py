import importlib
import pkgutil
import sys

_registry: dict[str, object] = {}
package = sys.modules[__name__]

for _, module_name, _ in pkgutil.iter_modules(package.__path__):
    if module_name.startswith("_") or module_name.endswith("_support") or module_name.endswith("_metrics"):
        continue
    module = importlib.import_module(f"{package.__name__}.{module_name}")
    trendline = getattr(module, "TRENDLINE", None)
    if trendline:
        _registry[trendline["id"]] = module


def get_all() -> list[object]:
    return list(_registry.values())


def get_by_id(trendline_id: str):
    return _registry.get(trendline_id)
