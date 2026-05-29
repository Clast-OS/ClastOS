"""PWLS seed file locations."""
from __future__ import annotations

import os

MODULE_DIR = os.path.dirname(__file__)
DATABASE_DIR = os.path.dirname(MODULE_DIR)
REPO_ROOT = os.path.abspath(os.path.join(DATABASE_DIR, "..", ".."))
LEGACY_DATA_DIR = os.path.join(DATABASE_DIR, "data")
PWLS_BUNDLE_DIR = os.path.join(REPO_ROOT, "PWLS")
FILE_CANDIDATES = {
    "companies.json": ["companies.json"],
    "tools.json": ["tools.json"],
    "curvesByTool.json": ["curvesByTool.json"],
    "curves.json": ["curves.json"],
    "pwls_properties.json": ["properties.json", "pwls_properties.json"],
}


def resolve_file(name: str) -> str:
    candidates = FILE_CANDIDATES.get(name, [name])
    for base_dir in (PWLS_BUNDLE_DIR, LEGACY_DATA_DIR):
        for candidate in candidates:
            path = os.path.join(base_dir, candidate)
            if os.path.exists(path):
                return path
    return os.path.join(PWLS_BUNDLE_DIR, candidates[0])


def json_path(name: str) -> str:
    return resolve_file(name).replace("'", "''")
