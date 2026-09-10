from __future__ import annotations

from io import BytesIO
from typing import Any


def parse_xlsx_bytes(data: bytes) -> dict[str, Any]:
    from openpyxl import load_workbook  # type: ignore
    workbook = load_workbook(filename=BytesIO(data), read_only=True, data_only=True)
    sheet = workbook[workbook.sheetnames[0]]
    header = None
    body: list[dict[str, Any]] = []
    for raw in sheet.iter_rows(values_only=True):
        values = ["" if value is None else str(value).strip() for value in raw]
        if header is None:
            if any(values):
                header = values
            continue
        if not any(values):
            continue
        row = {}
        for index, column in enumerate(header):
            row[column or f"col_{index + 1}"] = raw[index] if index < len(raw) else None
        body.append(row)
        if len(body) >= 500:
            break
    if not header:
        return {"columns": [], "rows": [], "sheet": sheet.title}
    return {"columns": header, "rows": body, "sheet": sheet.title}
