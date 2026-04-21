from __future__ import annotations


def measurement_expr(alias: str = "c") -> str:
    return (
        f"COALESCE({alias}.measurement, (SELECT quantity_type FROM aliases a "
        f"WHERE UPPER(a.original_name)=UPPER({alias}.curve_name) "
        f"OR UPPER(a.mnemonic)=UPPER({alias}.curve_name) "
        f"OR UPPER(a.standard_mnemonic)=UPPER({alias}.curve_name) "
        "LIMIT 1), '')"
    )


def mnemonic_expr(alias: str = "c") -> str:
    return (
        f"COALESCE((SELECT standard_mnemonic FROM aliases a "
        f"WHERE UPPER(a.original_name)=UPPER({alias}.curve_name) "
        f"OR UPPER(a.mnemonic)=UPPER({alias}.curve_name) "
        f"OR UPPER(a.standard_mnemonic)=UPPER({alias}.curve_name) "
        f"LIMIT 1), {alias}.curve_name)"
    )


def requirement_expr(axis: str, alias: str = "c") -> str:
    if axis == "measurement":
        return f"{measurement_expr(alias)} = ?"
    if axis == "mnemonic":
        return f"{mnemonic_expr(alias)} = ?"
    raise ValueError(f"Unsupported requirement axis: {axis}")
