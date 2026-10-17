"""Anchor review assistant for depth alignment."""

from __future__ import annotations

from .config import ReviewConfig
from .types import Anchor, Suggestion, Window

__all__ = ["Anchor", "ReviewConfig", "Suggestion", "Window", "review"]


def review(*args, **kwargs):
    from .pipeline import review as _review

    return _review(*args, **kwargs)
