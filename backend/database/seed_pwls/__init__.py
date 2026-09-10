"""PWLS seed entrypoints."""
from .seed_catalog import seed_pwls_catalog
from .seed_internal import seed_internal_vocabulary

__all__ = ["seed_internal_vocabulary", "seed_pwls_catalog"]
