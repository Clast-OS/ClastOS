"""Contract tests for the Julia router fine-tuning dataset.

No model weights needed: validates row shape (mirrors
``julia.data.validate_row`` without importing torch), production grounding
(options/questions match what the gate actually sends), split hygiene, and
byte-identical regeneration from the seed.
"""
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

from services.julia_decision import (
    DOMAIN_CRITERIA,
    DOMAIN_INSTRUCTIONS,
    NEEDS_LLM_FALSE,
    NEEDS_LLM_INSTRUCTIONS,
    NEEDS_LLM_TRUE,
    VALID_DOMAINS,
)

DATA_DIR = Path(__file__).resolve().parent.parent / "scripts" / "julia_router_data"
GENERATOR = Path(__file__).resolve().parent.parent / "scripts" / "generate_julia_router_data.py"


def _load(name: str) -> list[dict]:
    with (DATA_DIR / name).open() as fh:
        return [json.loads(line) for line in fh if line.strip()]


def test_dataset_files_exist_with_manifest():
    assert GENERATOR.exists()
    manifest = json.loads((DATA_DIR / "manifest.json").read_text())
    for name in ("train.jsonl", "valid.jsonl", "test.jsonl"):
        path = DATA_DIR / name
        assert path.exists()
        assert hashlib.sha256(path.read_bytes()).hexdigest() == manifest["files"][path.name]


def test_rows_satisfy_runtime_contract():
    expected_choice = [DOMAIN_CRITERIA[d] for d in VALID_DOMAINS]
    for name in ("train.jsonl", "valid.jsonl", "test.jsonl"):
        rows = _load(name)
        assert rows, name
        for row in rows:
            assert isinstance(row["state"], str) and row["state"]
            assert isinstance(row["question"], str) and row["question"]
            options = row["options"]
            assert isinstance(options, list) and 2 <= len(options) <= 20
            assert all(isinstance(o, str) and o for o in options)
            if row["type"] == "choice":
                assert options == expected_choice
                assert row["question"] == DOMAIN_INSTRUCTIONS
                assert row["target"] in range(len(VALID_DOMAINS))
            elif row["type"] == "noul":
                assert options == [NEEDS_LLM_FALSE, NEEDS_LLM_TRUE]
                assert row["question"] == NEEDS_LLM_INSTRUCTIONS
                assert row["target"] in (0, 1)
            else:
                raise AssertionError(f"unknown type {row['type']}")


def test_splits_disjoint_stratified_and_sized():
    splits = {name: _load(f"{name}.jsonl") for name in ("train", "valid", "test")}
    states = [[r["state"] for r in rows] for rows in splits.values()]
    assert len(set(states[0]) & set(states[1]) & set(states[2])) == 0
    assert len(set(states[0]) & set(states[1])) == 0
    assert len(set(states[0]) & set(states[2])) == 0
    assert len(set(states[1]) & set(states[2])) == 0
    total = sum(len(r) for r in splits.values())
    assert total >= 1400, f"expected >= 1400 rows, got {total}"
    for rows in splits.values():
        keys = {(r["type"], r["target"]) for r in rows}
        assert ("choice", 0) in keys and ("noul", 0) in keys and ("noul", 1) in keys
    assert len(splits["train"]) > len(splits["valid"]) + len(splits["test"])


def test_regeneration_is_deterministic(tmp_path):
    backend_dir = Path(__file__).resolve().parent.parent
    env = {**os.environ, "PYTHONPATH": str(backend_dir)}
    for run in ("a", "b"):
        proc = subprocess.run(
            [sys.executable, str(GENERATOR), "--out", str(tmp_path / run)],
            capture_output=True, text=True, cwd=backend_dir.parent, env=env,
        )
        assert proc.returncode == 0, proc.stderr
    for name in ("train.jsonl", "valid.jsonl", "test.jsonl", "manifest.json"):
        assert (tmp_path / "a" / name).read_bytes() == (tmp_path / "b" / name).read_bytes()
