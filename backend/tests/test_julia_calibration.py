"""Live calibration of the Julia-1 routing gate.

Runs ONLY when the model is installed and explicitly enabled
(``CLASTOS_JULIA_ENABLED=1`` + ``JULIA_MODEL_PATH``); otherwise skipped so
CI without weights stays green.

The bar (``MIN_ACCURACY``) is the contract for trusting the gate: if this
fails, keep the gate disabled and retune criteria/thresholds in
``services/julia_decision.py`` — do not lower the bar to make it pass.
"""
import os

import pytest

CASES = [
    # petrophysics
    ("show me the porosity in L05-07", "petrophysics"),
    ("what is Vshale and how is it computed?", "petrophysics"),
    ("why does Sw look wrong in washed-out shaly sand?", "petrophysics"),
    ("compare neutron and density response across the reservoir", "petrophysics"),
    # data
    ("list all wells with density curves", "data"),
    ("which wells have core data?", "data"),
    ("show curve values below 2000m in R-12", "data"),
    ("what files are in the vault for this well?", "data"),
    # canvas
    ("make a new canvas for the review meeting", "canvas"),
    ("rename the current canvas to Final", "canvas"),
    ("duplicate this canvas and drop the depth track", "canvas"),
    ("open a fresh canvas tab", "canvas"),
    # admin
    ("open the project in /data/field", "admin"),
    ("rename well X to Y", "admin"),
    ("remove well L05-07 from the project", "admin"),
    ("empty the trash", "admin"),
    # sop
    ("run the new-field-intake procedure", "sop"),
    ("preview the porosity SOP for this well", "sop"),
    ("execute the approved plan", "sop"),
    ("which procedures can handle this archive?", "sop"),
    # chat
    ("hello, what can you do?", "chat"),
    ("thanks, that helped", "chat"),
    ("who built this app?", "chat"),
    ("good morning", "chat"),
]

MIN_ACCURACY = 0.75


def _gate_ready() -> bool:
    if os.environ.get("CLASTOS_JULIA_ENABLED", "0").strip().lower() not in {"1", "true", "yes", "on"}:
        return False
    try:
        import julia  # noqa: F401
    except Exception:
        return False
    return bool(os.environ.get("JULIA_MODEL_PATH"))


@pytest.mark.skipif(not _gate_ready(), reason="Julia gate not enabled (needs weights + CLASTOS_JULIA_ENABLED=1)")
def test_julia_routing_calibration():
    from services.julia_decision import predict_routing

    correct, total, misses = 0, 0, []
    for message, expected in CASES:
        result = predict_routing(f"User request: {message}")
        total += 1
        got = result.get("domain") if result.get("available") else "<unavailable>"
        if got == expected:
            correct += 1
        else:
            misses.append(f"{message!r}: expected {expected}, got {got} "
                          f"(p={result.get('domain_prob')})")
    accuracy = correct / total
    print(f"\nJulia routing calibration: {correct}/{total} = {accuracy:.1%}")
    for miss in misses:
        print(f"  MISS {miss}")
    assert accuracy >= MIN_ACCURACY, f"Gate accuracy {accuracy:.1%} below {MIN_ACCURACY:.0%} bar"
