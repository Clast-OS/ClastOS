from .clavier import compute as clavier
from .gr_linear import compute as linear
from .larionov_old import compute as larionov_old
from .larionov_young import compute as larionov_young
from .steiber import compute as steiber

METHODS = {
    "linear": linear,
    "larionov_old": larionov_old,
    "larionov_young": larionov_young,
    "clavier": clavier,
    "steiber": steiber,
}

__all__ = ["METHODS"]
