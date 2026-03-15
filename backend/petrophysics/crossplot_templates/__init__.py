import importlib
import pkgutil
import sys

def get_for_axes(x_quantity_type: str, y_quantity_type: str) -> dict:
    lines = []
    package = sys.modules[__name__]
    
    for _, module_name, _ in pkgutil.iter_modules(package.__path__):
        full_module_name = f"{package.__name__}.{module_name}"
        module = importlib.import_module(full_module_name)
        
        if hasattr(module, 'TEMPLATE'):
            template = module.TEMPLATE
            if (template.get('x_quantity_type') == x_quantity_type and 
                template.get('y_quantity_type') == y_quantity_type):
                lines.extend(template.get('reference_lines', []))
                
    return {"lines": lines}
