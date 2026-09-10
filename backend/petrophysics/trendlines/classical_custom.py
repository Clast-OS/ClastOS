import ast
import numpy as np


def safe_eval_equation(equation: str, x: np.ndarray) -> np.ndarray:
    allowed = {'x': x, 'exp': np.exp, 'log': np.log, 'log10': np.log10}
    allowed.update({'sqrt': np.sqrt, 'sin': np.sin, 'cos': np.cos, 'abs': np.abs})
    allowed.update({'pi': np.pi, 'e': np.e})
    # Defense in depth (the API layer also caps length): unbounded power
    # towers like 9**9**9**9 are a CPU-DoS on the evaluator.
    if len(equation) > 500:
        raise ValueError("Equation too long")
    node = ast.parse(equation, mode='eval')
    power_count = sum(isinstance(child, ast.Pow) for child in ast.walk(node))
    if power_count > 3:
        raise ValueError("Too many exponentiations in equation")
    for child in ast.walk(node):
        if isinstance(child, ast.Call) and (not isinstance(child.func, ast.Name) or child.func.id not in allowed):
            raise ValueError("Invalid function in equation")
        if isinstance(child, ast.Name) and child.id not in allowed:
            raise ValueError("Invalid symbol in equation")
        if not isinstance(child, (ast.Add, ast.BinOp, ast.Call, ast.Constant, ast.Div, ast.Expression, ast.Load,
                                  ast.Mod, ast.Mult, ast.Name, ast.Pow, ast.Sub, ast.UAdd, ast.USub, ast.UnaryOp)):
            raise ValueError("Invalid expression in equation")
    return np.asarray(eval(compile(node, '<equation>', 'eval'), {"__builtins__": {}}, allowed), dtype=float)


def fit_custom(x: np.ndarray, equation: str) -> dict:
    return {"coefficients": [], "equation_str": equation, "y_pred": safe_eval_equation(equation, x)}
