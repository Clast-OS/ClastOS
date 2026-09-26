#!/usr/bin/env python3
"""Explicitly sync the pinned OSDU M27 reference values into a project DB."""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from database.connection import get_db
from services.osdu_reference_data import sync_osdu_m27


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project-db", type=Path, required=True)
    parser.add_argument("--cache", type=Path, required=True)
    parser.add_argument("--namespace", default=None,
                        help="Optional OSDU data-partition namespace; omit for template-only records.")
    args = parser.parse_args()
    get_db.initialize(str(args.project_db))
    with get_db.locked_connection() as conn:
        result = sync_osdu_m27(conn, cache_dir=args.cache, namespace=args.namespace)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
