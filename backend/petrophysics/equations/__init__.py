from dataclasses import dataclass
from typing import Any, List, Optional

@dataclass
class EquationInput:
    name: str
    description: str
    type: str

@dataclass
class EquationOutput:
    name: str
    description: str
    type: str

@dataclass
class EquationDefinition:
    id: str
    name: str
    description: str
    reference: str
    inputs: List[EquationInput]
    outputs: List[EquationOutput]

import importlib
import pkgutil
import sys

def get_all_equations() -> dict[str, Any]:
    equations = {}
    package = sys.modules[__name__]
    for _, module_name, is_pkg in pkgutil.walk_packages(package.__path__, package.__name__ + "."):
        try:
            module = importlib.import_module(module_name)
            if hasattr(module, 'EQUATION') and hasattr(module, 'compute'):
                equations[module.EQUATION.id] = module
        except ImportError:
            pass
    return equations

def get_equation(eq_id: str) -> Optional[Any]:
    return get_all_equations().get(eq_id)
