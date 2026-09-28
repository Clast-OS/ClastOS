"""Fine-tune Julia-1's decision head on the ClastOS router dataset.

Freezes the multilingual encoder and trains only the decision head
(``head`` + ``type_emb`` + ``scorer``) with cross-entropy over the option
targets. Head-only tuning keeps general language understanding intact while
teaching ClastOS's six domains, and trains on CPU in well under an hour for
~1500 short rows.

Reads ``scripts/julia_router_data/{train,valid}.jsonl`` (see
``generate_julia_router_data.py``). Writes a full loadable checkpoint copy
to ``--out`` (base files + tuned ``model.safetensors`` + train_report.json).
Checkpoints stay OUT of the repo — point ``JULIA_MODEL_PATH`` at ``--out``
and re-run ``tests/test_julia_calibration.py`` to verify the 75% bar.

Usage (run from backend/):
  PYTHONPATH=. python3 scripts/train_julia_router_head.py \\
    --base ~/.cache/clastos/models/Julia-1 \\
    --out ~/.cache/clastos/models/Julia-1-clastos \\
    --epochs 8 --lr 3e-4 --batch 16
"""
from __future__ import annotations

import argparse
import json
import random
import shutil
from pathlib import Path

import numpy as np
import torch
from safetensors.torch import save_file
from transformers import AutoTokenizer


def _load_rows(path: Path) -> list[dict]:
    rows = []
    with path.open() as fh:
        for line in fh:
            if line.strip():
                row = json.loads(line)
                rows.append({k: row[k] for k in ("state", "question", "options", "type")})
                rows[-1]["target"] = row["target"]
    return rows


def _batches(rows: list[dict], collate, targets: list[int], batch_size: int, shuffle: bool,
             rng: random.Random):
    order = list(range(len(rows)))
    if shuffle:
        rng.shuffle(order)
    for i in range(0, len(order), batch_size):
        idx = order[i:i + batch_size]
        batch = collate([rows[j] for j in idx], include_targets=False)
        yield batch, torch.tensor([targets[j] for j in idx], dtype=torch.long)


@torch.no_grad()
def _accuracy(model, collate, rows: list[dict], targets: list[int], batch_size: int) -> float:
    model.eval()
    correct, total = 0, 0
    for batch, gold in _batches(rows, collate, targets, batch_size, False, random.Random(0)):
        pred = model(**batch).argmax(dim=-1)
        correct += int((pred == gold).sum())
        total += len(gold)
    return correct / total if total else 0.0


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", required=True, help="Base Julia-1 model directory")
    parser.add_argument("--out", required=True, help="Output checkpoint directory (outside the repo)")
    parser.add_argument("--data", default="scripts/julia_router_data")
    parser.add_argument("--epochs", type=int, default=8)
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument("--batch", type=int, default=16)
    parser.add_argument("--seed", type=int, default=7)
    args = parser.parse_args()

    from julia.data import Collator
    from julia.model import JuliaDecisionModel

    torch.manual_seed(args.seed)
    random.seed(args.seed)

    data = Path(args.data)
    train_rows = _load_rows(data / "train.jsonl")
    valid_rows = _load_rows(data / "valid.jsonl")
    train_targets = [r.pop("target") for r in train_rows]
    valid_targets = [r.pop("target") for r in valid_rows]

    tokenizer = AutoTokenizer.from_pretrained(Path(args.base) / "tokenizer", trust_remote_code=False)
    model = JuliaDecisionModel.from_pretrained(args.base)
    model.float()
    for param in model.encoder.parameters():
        param.requires_grad_(False)
    for param in model.act_head.parameters():
        param.requires_grad_(False)
    trainable = [p for p in model.parameters() if p.requires_grad]
    print(f"Trainable params: {sum(p.numel() for p in trainable) / 1e6:.2f}M "
          f"({len(train_rows)} train / {len(valid_rows)} valid rows)")

    collate = Collator(tokenizer, 1024, 512)
    opt = torch.optim.AdamW(trainable, lr=args.lr)
    loss_fn = torch.nn.CrossEntropyLoss()
    rng = random.Random(args.seed)

    best_acc, best_state = -1.0, None
    for epoch in range(1, args.epochs + 1):
        model.train()
        total_loss, steps = 0.0, 0
        for batch, gold in _batches(train_rows, collate, train_targets, args.batch, True, rng):
            opt.zero_grad()
            loss = loss_fn(model(**batch), gold)
            loss.backward()
            opt.step()
            total_loss += float(loss.detach())
            steps += 1
        acc = _accuracy(model, collate, valid_rows, valid_targets, args.batch)
        print(f"epoch {epoch}/{args.epochs} loss={total_loss / max(steps, 1):.4f} valid_acc={acc:.1%}", flush=True)
        if acc > best_acc:
            best_acc = acc
            best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}

    out = Path(args.out)
    if out.exists():
        raise SystemExit(f"Refusing to overwrite existing {out}; remove it first.")
    shutil.copytree(args.base, out, ignore=shutil.ignore_patterns("*.pt", "*.bin"))
    model.load_state_dict(best_state, strict=True)
    save_file(model.state_dict(), str(out / "model.safetensors"))
    manifest = json.loads((data / "manifest.json").read_text())
    (out / "train_report.json").write_text(json.dumps({
        "base": args.base, "seed": args.seed, "epochs": args.epochs, "lr": args.lr,
        "best_valid_acc": best_acc, "data_manifest": manifest["files"],
    }, indent=2) + "\n")
    print(f"Best valid_acc={best_acc:.1%}. Checkpoint -> {out}")
    print("Verify: JULIA_MODEL_PATH=%s CLASTOS_JULIA_ENABLED=1 "
          "python3 -m pytest tests/test_julia_calibration.py -o addopts= -s" % out)


if __name__ == "__main__":
    main()
