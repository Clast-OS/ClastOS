"""Generate the Julia-1 router fine-tuning dataset (deterministic).

Produces typed-decision JSONL rows (``state/question/options/type/target``)
compatible with ``julia.data.validate_row`` and the ``julia`` inference
runtime, plus a manifest with per-file SHA-256 provenance.

Training matches production exactly: option descriptions and question texts
are imported from ``services.julia_decision`` (the same strings the gate
sends), and states use the same history framing as
``agent.router._julia_state``. Determinism is seeded; re-running with the
same seed must reproduce byte-identical files (enforced by tests).

Layout (default ``backend/scripts/julia_router_data/``):
  train.jsonl / valid.jsonl / test.jsonl (80/10/10, stratified, deduped
  across splits so no state leaks) + manifest.json.

Row budget: 6 domains x ~200 choice rows + ~500 noul rows (~1700 total).
Weights stay out of the repo: only these KB-sized JSONL files are committed.

Usage:
  python3 backend/scripts/generate_julia_router_data.py [--out DIR] [--seed N]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import random
from pathlib import Path
from types import SimpleNamespace

from agent.router import _julia_state
from services.julia_decision import (
    DOMAIN_CRITERIA,
    DOMAIN_INSTRUCTIONS,
    NEEDS_LLM_FALSE,
    NEEDS_LLM_INSTRUCTIONS,
    NEEDS_LLM_TRUE,
    VALID_DOMAINS,
)

VERSION = 1
DEFAULT_SEED = 20260927

WELLS = ["L05-07", "R-12", "K-03", "M-11", "B-04"]
CURVES = ["GR", "NPHI", "RHOB", "DT", "CALI", "DRHO", "PEF", "RT"]
DEPTHS = ["1500", "2000", "2350", "3100"]
FILES = ["well_A.las", "survey_12.dlis", "core_report.pdf", "rca_table.xlsx"]
PATHS = ["/data/field", "/data/north", "/archive/2024"]
NAMES = ["Final", "Review", "Q3-Board"]
SOPS = ["new-field-intake", "big-archive-intake", "load-porosity-suite"]

TEMPLATES: dict[str, list[str]] = {
    "petrophysics": [
        "add a {c1} vs {c2} crossplot for well {w}",
        "open the {c} histogram for {w}",
        "compute Vshale for {w} over the reservoir interval",
        "show me the porosity in {w}",
        "compare {c1} and {c2} response across the reservoir in {w}",
        "flag bad-hole intervals where DRHO exceeds 0.2 in {w}",
        "overlay the {c} curves from {w} and {w2} on one track",
        "estimate porosity from {c1}-{c2} in {w}",
        "plot {c} against depth for {w} between {d1}m and {d2}m",
        "summarize the petrophysical results for {w}",
        "is the density correction acceptable in {w}?",
        "which mineral lines fit this {c1}-{c2} cluster in {w}?",
        "calculate water saturation for the pay zone in {w}",
        "show net-pay cutoffs for {w}",
        "pick the shale baseline on {c} for {w}",
    ],
    "data": [
        "list all wells with {c} curves",
        "which wells have core data?",
        "show curve values below {d1}m in {w}",
        "what files are in the vault for {w}?",
        "list the datasets in {w}",
        "find wells missing {c}",
        "what mnemonics are still unmapped in {w}?",
        "preview the DLIS holdings for {w}",
        "what is the depth range of {c} in {w}?",
        "show the coverage matrix for the project",
        "which wells lack a {c1}-{c2} pair?",
        "search the catalog for {c} measurements",
        "what units does {c} use in {w}?",
        "stage the {f} file for review",
        "how many curves did {f} contribute?",
    ],
    "canvas": [
        "make a new canvas for the review meeting",
        "rename the current canvas to {name}",
        "duplicate this canvas and drop the depth track",
        "open a fresh canvas tab",
        "add {c} from {w} to the active canvas",
        "remove the {c} track from the canvas",
        "save the current canvas layout as {name}",
        "show {w} and {w2} side by side on the canvas",
        "switch back to the {name} canvas",
        "close the histogram tab",
    ],
    "admin": [
        "open the project in {path}",
        "rename well {w} to {w2}",
        "remove well {w} from the project",
        "empty the trash",
        "restore {w} from trash",
        "create a zonation dataset for {w}",
        "close the current project",
        "change the project unit system to feet",
        "who has this project open right now?",
        "set the data directory to {path}",
        "rename well X to Y",
        "rename well A-1 to B-2",
        "delete well {w} and its curves",
        "restore the {w} dataset from trash",
    ],
    "sop": [
        "run the {sop} procedure",
        "preview the {sop} plan for {w}",
        "execute the approved plan",
        "carry out the approved plan",
        "run the approved plan now",
        "execute the approved {sop} plan",
        "which procedures can handle this archive?",
        "what user-node capabilities fit acoustic data?",
        "resume the intake runbook from stage 3",
        "list the available SOPs",
        "hand the porosity intent to the agent",
        "preview the {c} SOP for {w}",
        "preview the Vshale procedure for this well",
        "which SOPs fit this archive?",
        "which procedure should handle these files?",
        "run the {sop} workflow for {w}",
    ],
    "chat": [
        "hello, what can you do?",
        "thanks, that helped",
        "who built this app?",
        "good morning",
        "what is ClastOS?",
        "bye for now",
        "can you explain that in simpler terms?",
        "where do I find the settings?",
        "who made ClastOS?",
        "who developed this application?",
        "who created this software?",
    ],
}

REASONING_TEMPLATES = [
    "why does Sw look wrong in washed-out shaly sand in {w}?",
    "what is Vshale and how is it computed?",
    "which wells should I prioritize for review and why?",
    "explain the difference between measured and true depth",
    "what saturation model suits shaly sands in {w}?",
    "how do I choose between these two porosity trends?",
    "is this reservoir commercial? walk me through it",
    "why is {c} reading high across the whole interval?",
]


PRE = ["", "please ", "can you ", "could you ", ""]
POST = ["", " please", " now", " for me", ""]


def _message(rng: random.Random, template: str) -> str:
    text = template.format(**_slots(rng))
    pre, post = rng.choice(PRE), rng.choice(POST)
    if text.endswith("?") and post == "":
        return f"{pre}{text}"
    if text.endswith("?"):
        return f"{pre}{text[:-1]}{post}?"
    return f"{pre}{text}{post}"


def _slots(rng: random.Random) -> dict[str, str]:
    w, w2 = rng.sample(WELLS, 2)
    c1, c2 = rng.sample(CURVES, 2)
    d1, d2 = sorted(rng.sample(DEPTHS, 2))
    return {
        "w": w, "w2": w2, "c": rng.choice(CURVES), "c1": c1, "c2": c2,
        "d1": d1, "d2": d2, "f": rng.choice(FILES), "path": rng.choice(PATHS),
        "name": rng.choice(NAMES), "sop": rng.choice(SOPS),
    }


def _history(rng: random.Random, domain: str, message: str):
    """Production-shaped context: 0-2 prior turns, sometimes cross-domain."""
    if rng.random() < 0.7:
        return None
    other = rng.choice([d for d in VALID_DOMAINS if d != domain]) if rng.random() < 0.4 else domain
    prior = _message(rng, rng.choice(TEMPLATES[other]))
    parts = [SimpleNamespace(part_kind="user-prompt", content=prior),
             SimpleNamespace(part_kind="text", content="Done.")]
    if rng.random() < 0.4:
        parts.append(SimpleNamespace(part_kind="user-prompt",
                                     content=_message(rng, rng.choice(TEMPLATES[domain]))))
    return parts


def _choice_rows(rng: random.Random, per_domain: int) -> list[dict]:
    options = [DOMAIN_CRITERIA[d] for d in VALID_DOMAINS]
    rows: list[dict] = []
    for domain in VALID_DOMAINS:
        seen: set[str] = set()
        attempts = 0
        while len(seen) < per_domain and attempts < per_domain * 20:
            attempts += 1
            message = _message(rng, rng.choice(TEMPLATES[domain]))
            state = _julia_state(message, _history(rng, domain, message))
            if state in seen:
                continue
            seen.add(state)
            rows.append({
                "state": state,
                "question": DOMAIN_INSTRUCTIONS,
                "options": options,
                "type": "choice",
                "target": VALID_DOMAINS.index(domain),
                "meta": {"domain": domain, "split_hint": "choice"},
            })
    return rows


def _noul_rows(rng: random.Random, per_class: int) -> list[dict]:
    options = [NEEDS_LLM_FALSE, NEEDS_LLM_TRUE]
    rows: list[dict] = []
    routine_pool = [t for d in ("petrophysics", "data", "canvas", "admin", "sop")
                    for t in TEMPLATES[d][:6]]
    for target, pool in ((0, routine_pool), (1, REASONING_TEMPLATES)):
        seen: set[str] = set()
        attempts = 0
        while len(seen) < per_class and attempts < per_class * 20:
            attempts += 1
            message = _message(rng, rng.choice(pool))
            state = _julia_state(message, None)
            if state in seen:
                continue
            seen.add(state)
            rows.append({
                "state": state,
                "question": NEEDS_LLM_INSTRUCTIONS,
                "options": options,
                "type": "noul",
                "target": target,
                "meta": {"needs_llm": bool(target), "split_hint": "noul"},
            })
    return rows


def generate(seed: int = DEFAULT_SEED, per_domain: int = 200,
             per_noul_class: int = 250) -> list[dict]:
    rng = random.Random(seed)
    rows = _choice_rows(rng, per_domain) + _noul_rows(rng, per_noul_class)
    deduped: dict[str, dict] = {}
    for row in rows:
        deduped.setdefault(row["state"], row)
    return sorted(deduped.values(), key=lambda r: r["state"])


def split(rows: list[dict], seed: int = DEFAULT_SEED) -> dict[str, list[dict]]:
    rng = random.Random(seed + 1)
    groups: dict[tuple, list[dict]] = {}
    for row in rows:
        key = (row["type"], row["target"])
        groups.setdefault(key, []).append(row)
    out = {"train": [], "valid": [], "test": []}
    for group in groups.values():
        rng.shuffle(group)
        n = len(group)
        n_test = max(1, n // 10)
        n_valid = max(1, n // 10)
        out["test"].extend(group[:n_test])
        out["valid"].extend(group[n_test:n_test + n_valid])
        out["train"].extend(group[n_test + n_valid:])
    for split_rows in out.values():
        split_rows.sort(key=lambda r: r["state"])
    return out


def _sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", default="scripts/julia_router_data",
                        help="Output dir, resolved against the backend directory (run from backend/).")
    parser.add_argument("--seed", type=int, default=DEFAULT_SEED)
    args = parser.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    splits = split(generate(seed=args.seed))
    manifest = {"version": VERSION, "seed": args.seed, "files": {}, "counts": {}}
    for name, split_rows in splits.items():
        path = out / f"{name}.jsonl"
        with path.open("w") as fh:
            for row in split_rows:
                fh.write(json.dumps(row) + "\n")
        manifest["files"][path.name] = _sha(path)
        counts: dict[str, int] = {}
        for row in split_rows:
            key = f"{row['type']}:{row['target']}"
            counts[key] = counts.get(key, 0) + 1
        manifest["counts"][name] = {"rows": len(split_rows), "by_type_target": counts}
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    total = sum(v["rows"] for v in manifest["counts"].values())
    print(f"Wrote {total} rows to {out} (seed {args.seed})")


if __name__ == "__main__":
    main()
