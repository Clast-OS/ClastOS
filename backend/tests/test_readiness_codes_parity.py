"""Parity test: TS and Python readiness code catalogs must match on {code, severity}."""
import json
import subprocess
from pathlib import Path


def _load_python_codes():
    from workflow.contracts.readiness_codes import CATALOG
    return {c["code"]: c["severity"] for c in CATALOG.values()}


def _load_ts_codes():
    # Try both possible locations (from root or from backend)
    possible_paths = [
        Path(__file__).parent.parent / "src" / "renderer" / "features" / "workflow" / "editor" / "contracts" / "readinessCodes.ts",
        Path(__file__).parent.parent.parent / "src" / "renderer" / "features" / "workflow" / "editor" / "contracts" / "readinessCodes.ts",
        Path(__file__).parent.parent / "src" / "renderer" / "workflow" / "contracts" / "readinessCodes.ts",
        Path(__file__).parent.parent.parent / "src" / "renderer" / "workflow" / "contracts" / "readinessCodes.ts"
    ]
    ts_path = None
    for p in possible_paths:
        if p.exists():
            ts_path = p
            break
    
    if not ts_path:
        raise FileNotFoundError(f"Could not find readinessCodes.ts in any of: {possible_paths}")

    content = ts_path.read_text()
    codes = {}
    for line in content.splitlines():
        line = line.strip()
        if line.startswith("severity:"):
            # Previous line should have the code
            pass
    # Simpler: find all CODE entries
    import re
    entries = re.findall(r"(\w+):\s*\{[^}]*severity:\s*'(\w+)'", content, re.DOTALL)
    for code, severity in entries:
        codes[code] = severity
    return codes


def test_readiness_codes_parity():
    py_codes = _load_python_codes()
    ts_codes = _load_ts_codes()

    assert set(py_codes.keys()) == set(ts_codes.keys()), (
        f"Code mismatch. Python: {set(py_codes.keys()) - set(ts_codes.keys())}, "
        f"TS: {set(ts_codes.keys()) - set(py_codes.keys())}"
    )

    for code in py_codes:
        assert py_codes[code] == ts_codes[code], (
            f"Severity mismatch for {code}: Python={py_codes[code]}, TS={ts_codes[code]}"
        )
