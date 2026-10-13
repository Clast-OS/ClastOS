from .bateman_konen import compute, compute_density_porosity

METHODS = {
    "bateman_konen": compute,
}

__all__ = ["METHODS", "compute", "compute_density_porosity"]
