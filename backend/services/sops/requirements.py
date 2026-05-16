from __future__ import annotations


def node_requirements(capability: dict) -> list[dict]:
    rows = []
    for value in capability.get("input_measurements", []):
        rows.append({"axis": "measurement", "value": value, "source": "user_node_hint"})
    for value in capability.get("input_curve_names", []):
        rows.append({"axis": "mnemonic", "value": value, "source": "user_node_hint"})
    return _unique(rows)


def _unique(rows: list[dict]) -> list[dict]:
    seen, result = set(), []
    for row in rows:
        key = (row["axis"], str(row["value"]).lower())
        if row["value"] and key not in seen:
            seen.add(key)
            result.append(row)
    return result
