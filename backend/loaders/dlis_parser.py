from dataclasses import dataclass, field


@dataclass
class DLISParseResult:
    file_type: str = "dlis"
    storage_unit_label: int | None = None
    logical_record_segment_length: int | None = None
    warnings: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)


class DLISParser:
    def parse(self, content: bytes) -> DLISParseResult:
        result = DLISParseResult()
        if len(content) < 4:
            result.errors.append("DLIS header requires at least 4 bytes.")
            return result
        if content[:2] != b"\x20\x00":
            result.errors.append("Invalid DLIS storage unit label.")
            return result
        result.storage_unit_label = int.from_bytes(content[:2], "big")
        result.logical_record_segment_length = int.from_bytes(content[2:4], "big")
        return result
