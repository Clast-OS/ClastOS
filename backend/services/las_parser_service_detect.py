"""LAS file type detection."""


def detect_file_type(full_path: str) -> str:
    try:
        with open(full_path, "r", encoding="utf-8", errors="replace") as f:
            first_lines = []
            for _ in range(5):
                line = f.readline()
                if not line:
                    break
                first_lines.append(line.strip())
            for line in first_lines:
                if line.startswith("~"):
                    return "las"
            for line in first_lines:
                if "," in line and len(line.split(",")) >= 2:
                    return "csv"
            return "unknown"
    except Exception:
        return "unknown"
