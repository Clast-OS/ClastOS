"""Header-only LIS79 structure inventory (mudlog LIS files).

Reads LIS79 tape-image files well enough to enumerate what the archive
actually holds — file-header consult values (well identity), data-format
specification records (channel mnemonics, units, representation codes) and
the depth span of every logical pass — without decoding bulk curve data.

Scope notes (deliberate):
- Only numeric representation codes needed for depth (68 = 32-bit LIS float,
  66 = unsigned int) are decoded; anything else yields channels without a
  depth span rather than a guess.
- Files that fail structural validation return an error instead of partial
  data; the inventory layer reports them as ``unparsed_format``.
"""
from __future__ import annotations

import math
import struct
from typing import Any

_LR_HEAD = struct.Struct("BB")
_PR_HEAD = struct.Struct(">HH")
_DSB = struct.Struct(">4s6s8s4sI2h3x2B5x")
_DSB_SIZE = 40

# PR attribute bits (LSB numbering on the big-endian u16).
_PR_SUCCESSOR = 1 << 0
_PR_PREDECESSOR = 1 << 1
_PR_RECORD_NUMBER = 1 << 9
_PR_FILE_NUMBER = 1 << 10
_PR_CHECKSUM = 1 << 12

# LR types we parse or skip with known fixed sizes (total incl. 2B header).
_LR_FIXED = {
    128: 58,    # file header
    129: 58,    # file trailer
    130: 128,   # tape header
    131: 128,   # tape trailer
    132: 128,   # reel header
    133: 128,   # reel trailer
}
_LR_STRUCTURAL = frozenset({34, 39, 42, 47, 64, 65, 128, 129, 130, 131, 132, 133})

# representation code -> byte size (only codes needed for depth are decoded)
_REP_SIZE = {65: 1, 66: 1, 68: 4, 70: 4, 73: 4, 77: 1, 79: 2}

_CB_TYPES = frozenset({73, 0, 69})
_RC_TEXT = 65
_RC_UINT = 66
_RC_F32 = 68

_DEPTH_UNITS = frozenset({
    "M", "METER", "METERS", "METRE", "FT", "FEET", "F", "FOOT",
    ".1IN", "0.1IN", "IN", "INCH", "INCHES", "MM", "CM",
})

# depth unit -> meters (plausibility gate only; spans stay in native units)
_X_TO_M = {
    "M": 1.0, "METER": 1.0, "METERS": 1.0, "METRE": 1.0,
    "FT": 0.3048, "FEET": 0.3048, "F": 0.3048, "FOOT": 0.3048,
    ".1IN": 0.00254, "0.1IN": 0.00254,
    "IN": 0.0254, "INCH": 0.0254, "INCHES": 0.0254,
    "MM": 0.001, "CM": 0.01,
}


def _from68(word: int) -> float:
    """Decode a LIS79 rep-68 32-bit float (sign-magnitude mantissa)."""
    mant = word & 0x80000000
    negative = mant != 0
    if negative:
        mant *= -1
    mant >>= 8
    mant |= word & 0x007FFFFF
    exp = (word & 0x7F800000) >> 23
    exp = (104 - exp) if negative else (exp - 151)
    return math.ldexp(mant, exp)


def _from70(word: int) -> float:
    """Decode a LIS79 rep-70 16.16 fixed-point value."""
    value = ((word >> 16) & 0xFFFF) + float(word & 0xFFFF) / (1 << 16)
    if word & 0x80000000:
        value -= 0x10000
    return value


def _decode_rep(rep: int, raw: bytes) -> Any:
    if rep == _RC_TEXT:
        return raw.decode("ascii", errors="replace")
    if rep in (_RC_UINT, 77):
        if len(raw) != 1:
            raise ValueError(f"rep {rep} needs 1 byte, got {len(raw)}")
        return int.from_bytes(raw, "big", signed=False)
    if rep == 79:
        if len(raw) != 2:
            raise ValueError(f"rep 79 needs 2 bytes, got {len(raw)}")
        return int.from_bytes(raw, "big", signed=False)
    if rep == 73:
        if len(raw) != 4:
            raise ValueError(f"rep 73 needs 4 bytes, got {len(raw)}")
        return int.from_bytes(raw, "big", signed=False)
    if rep == 70:
        if len(raw) != 4:
            raise ValueError(f"rep 70 needs 4 bytes, got {len(raw)}")
        return _from70(int.from_bytes(raw, "big", signed=False))
    if rep == _RC_F32 and len(raw) == 4:
        return _from68(int.from_bytes(raw, "big", signed=False))
    raise ValueError(f"unsupported rep code {rep} for value decode")


def _ascii(value: bytes) -> str:
    return value.decode("ascii", errors="replace")


def _back_ok(back: int, prev: int | None, pos: int) -> bool:
    """Tolerate writer quirks in TIF back links (self-references observed)."""
    if prev is None:
        return back == 0
    return back == prev or back == pos


def _is_tif_chain(data: bytes, little: bool) -> bool:
    """Validate the 12-byte TIF marker chain (type/prev/next u32).

    Type-1 sets are tape marks (no physical records); they are accepted and
    skipped mid-chain.
    """
    endian = "<" if little else ">"
    pos, prev = 0, None
    seen = 0
    size = len(data)
    if size < 12:
        return False
    while 0 <= pos <= size - 12:
        typ, back, nxt = struct.unpack(endian + "III", data[pos:pos + 12])
        if typ not in (0, 1):
            return False
        if not _back_ok(back, prev, pos):
            return False
        if typ == 1:
            if nxt == pos or not 0 <= nxt <= size:
                return False
            prev, pos = pos, nxt
        else:
            if not 12 < nxt <= size:
                return False
            prev, pos, seen = pos, nxt, seen + 1
        if seen > 100000:
            return False
    return prev is not None


def _tif_sets(data: bytes) -> list[tuple[int, int]] | None:
    """Return (set_start, set_end) spans holding physical records.

    Tape-mark (type-1) sets carry no records and are skipped. None means a
    raw PR stream without TIF markers.
    """
    for little in (True, False):
        if _is_tif_chain(data, little):
            endian = "<" if little else ">"
            spans, pos, size = [], 0, len(data)
            while 0 <= pos <= size - 12:
                typ, _back, nxt = struct.unpack(endian + "III", data[pos:pos + 12])
                end = nxt if 12 < nxt <= size else size
                if typ == 0:
                    spans.append((pos, end))
                if typ == 1 and end == size:
                    break
                pos = end
            return spans
    return None


def _pr_logical_data(data: bytes, start: int, end: int) -> tuple[list[bytes], list[int]]:
    """Split TIF-set/PR bytes into logical-data chunks + LR-start offsets."""
    chunks: list[bytes] = []
    lr_starts: list[int] = []
    total = 0
    pos = start
    prev_successor = False
    first = True
    while pos + 4 <= end:
        length, attr = _PR_HEAD.unpack(data[pos:pos + 4])
        if length < 4 or pos + length > end:
            raise ValueError(f"bad physical-record length {length} at 0x{pos:x}")
        trailer = 0
        if attr & _PR_RECORD_NUMBER:
            trailer += 2
        if attr & _PR_FILE_NUMBER:
            trailer += 2
        if attr & _PR_CHECKSUM:
            trailer += 2
        body = data[pos + 4:pos + length - trailer]
        if first or not prev_successor:
            lr_starts.append(total)
        chunks.append(body)
        total += len(body)
        prev_successor = bool(attr & _PR_SUCCESSOR)
        first = False
        pos += length
    return chunks, lr_starts


def _assemble(data: bytes) -> tuple[bytes, set[int]]:
    """Concatenate PR logical data into one stream + framing LR starts."""
    spans = _tif_sets(data)
    out = bytearray()
    starts: set[int] = set()
    total = 0
    # Successor chaining runs across TIF-set boundaries (sets are physical
    # chunking, not logical); only the file's first PR starts an LR outright.
    prev_successor = False
    first_pr = True
    ranges = [(s0 + 12, s1) for s0, s1 in spans] if spans is not None else [(0, len(data))]
    for s0, s1 in ranges:
        pos = s0
        while pos + 4 <= s1:
            rest = data[pos:s1]
            if len(rest) < 4:
                break
            if all(b == 0 for b in rest):
                break  # zero padding past the last physical record
            length, attr = _PR_HEAD.unpack(data[pos:pos + 4])
            if length < 4 or pos + length > s1:
                raise ValueError(f"bad physical-record length {length} at 0x{pos:x}")
            trailer = 0
            if attr & _PR_RECORD_NUMBER:
                trailer += 2
            if attr & _PR_FILE_NUMBER:
                trailer += 2
            if attr & _PR_CHECKSUM:
                trailer += 2
            if first_pr or not prev_successor:
                starts.add(total)
            out += data[pos + 4:pos + length - trailer]
            total += length - 4 - trailer
            prev_successor = bool(attr & _PR_SUCCESSOR)
            first_pr = False
            pos += length
        leftover = data[pos:s1]
        if any(b != 0 for b in leftover):
            raise ValueError(f"non-zero padding at 0x{pos:x}")
    return bytes(out), starts


def _parse_cbs(body: bytes) -> list[tuple[int, int, int, int, bytes, bytes, bytes]]:
    """Parse component blocks: (type, rc, size, category, mnem, units, value)."""
    out = []
    pos = 0
    while pos + 12 <= len(body):
        typ, rc, size, cat = body[pos], body[pos + 1], body[pos + 2], body[pos + 3]
        if typ not in _CB_TYPES or rc not in _REP_SIZE:
            break
        mnem, units = body[pos + 4:pos + 8], body[pos + 8:pos + 12]
        if rc == _RC_TEXT:
            end = pos + 12 + size
        else:
            end = pos + 12 + _REP_SIZE[rc]
        if end > len(body):
            break
        out.append((typ, rc, size, cat, mnem, units, body[pos + 12:end]))
        pos = end
    return out


def _consult_values(body: bytes) -> dict[str, str]:
    """MNEM-name -> VALU mapping from a type-34 consult record."""
    values: dict[str, str] = {}
    current: str | None = None
    for _typ, rc, _size, _cat, mnem, _units, value in _parse_cbs(body):
        tag = _ascii(mnem).strip()
        if tag == "MNEM" and rc == _RC_TEXT:
            current = _ascii(value).strip()
        elif tag == "VALU" and current and rc == _RC_TEXT:
            values[current] = _ascii(value).strip()
    return values


def _parse_ebs(body: bytes) -> tuple[dict[int, Any], int]:
    """Entry blocks -> ({type: value}, end offset). Terminator type 0 ends."""
    values: dict[int, Any] = {}
    pos = 0
    while pos + 3 <= len(body):
        typ, size, rep = body[pos], body[pos + 1], body[pos + 2]
        if pos + 3 + size > len(body):
            raise ValueError(f"entry block type={typ} overruns record end")
        if typ == 0:
            return values, pos + 3 + size
        if rep not in _REP_SIZE:
            raise ValueError(f"bad entry block type={typ} size={size} rep={rep}")
        raw = body[pos + 3:pos + 3 + size]
        try:
            values[typ] = _decode_rep(rep, raw) if rep != _RC_TEXT else _ascii(raw)
        except ValueError as exc:
            raise ValueError(f"entry block {typ}: {exc}") from exc
        pos += 3 + size
    raise ValueError("entry blocks run past record end without terminator")


def _valid_dsb(block: bytes) -> bool:
    if len(block) != _DSB_SIZE:
        return False
    mnem, _serv_id, _serv_ord, units, _api, _fnum, size, samples, rep = _DSB.unpack(block)
    name, unit = _ascii(mnem), _ascii(units)
    if rep not in _REP_SIZE or size <= 0 or samples < 1:
        return False
    if not name.strip() or any(c not in "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ._-" for c in name):
        return False
    if any(c not in "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 ./_%-" for c in unit):
        return False
    rep_size = _REP_SIZE[rep]
    return size % (rep_size * samples) == 0


def _parse_dsb(block: bytes) -> dict[str, Any]:
    mnem, _serv_id, _serv_ord, units, _api, _fnum, size, samples, rep = _DSB.unpack(block)
    return {"mnemonic": _ascii(mnem).strip(), "unit": _ascii(units).strip() or None,
            "rep": rep, "size": size, "samples": samples}


def _plausible_lr_at(stream: bytes, pos: int) -> bool:
    return pos + 2 <= len(stream) and stream[pos] in _LR_STRUCTURAL


def _trial_eb_prefix(stream: bytes, pos: int) -> bool:
    """Cheap check that a DFSR/consult candidate starts sanely.

    A bare terminator is not enough: at least one entry block plus one
    valid datum-spec block must follow, otherwise float data that happens
    to start with 0x40 can impersonate a record header.
    """
    try:
        if stream[pos] == 64:
            ebs, end = _parse_ebs(stream[pos + 2:pos + 512])
            if not ebs:
                return False
            rel = end
            return _valid_dsb(stream[pos + 2 + rel:pos + 2 + rel + _DSB_SIZE])
        if stream[pos] == 34:
            typ, rc = stream[pos + 2], stream[pos + 3]
            mnem = stream[pos + 8:pos + 12]
            return (typ in _CB_TYPES and rc in _REP_SIZE
                    and bool(_ascii(mnem).strip()))
        return False
    except (ValueError, IndexError):
        return False


def _tail_chain_to_eof(stream: bytes, pos: int) -> bool:
    """A file/tape/reel trailer candidate is only real if the fixed-size
    trailer chain lands exactly on EOF."""
    if stream[pos] == 129:
        return pos + 58 + 128 + 128 == len(stream) or pos + 58 == len(stream)
    if stream[pos] in (131, 133):
        return pos + 128 == len(stream) or (
            stream[pos] == 131 and pos + 256 == len(stream))
    return False


def _tail_scan(stream: bytes, start: int) -> int | None:
    """Byte-scan for a trailer chain landing exactly on EOF (no FP possible)."""
    for off in range(start, len(stream) - 1):
        typ = stream[off]
        if typ in (129, 131, 133) and stream[off + 1] < 128 and _tail_chain_to_eof(stream, off):
            return off
    return None


class _LisWalk:
    """Sequential parse of the concatenated logical stream."""

    def __init__(self, stream: bytes, framing_starts: set[int]):
        self.s = stream
        self.pos = 0
        self.framing_starts = framing_starts
        self.seen_starts = [0]
        self.spans: list[tuple[int, int]] = []
        self._saw_trailer = False
        self.consult: dict[str, str] = {}
        self.frames: list[dict[str, Any]] = []
        self.regions: list[tuple[int, int, int]] = []  # (data_start, data_end, frame_idx)

    def _cover(self, start: int, end: int) -> None:
        self.spans.append((start, end))
        self.seen_starts.append(end)

    def run(self) -> None:
        s = self.s
        while self.pos + 2 <= len(s):
            rest = s[self.pos:]
            if rest and all(b in (0x00, 0xFF) for b in rest) and self._saw_trailer:
                self._cover(self.pos, len(s))  # erased-tape fill past the trailer
                self.pos = len(s)
                break
            start = self.pos
            lr_type, _attr = s[start], s[start + 1]
            if lr_type in _LR_FIXED:
                self.pos += _LR_FIXED[lr_type]
                if lr_type in (129, 131, 133):
                    self._saw_trailer = True
                self._cover(start, self.pos)
            elif lr_type == 34:
                self._consult()
            elif lr_type == 64:
                self._dfsr()
            elif lr_type in (0, 1):
                raise ValueError(f"bare data record at 0x{self.pos:x} with no governing DFSR")
            else:
                raise ValueError(f"unknown logical-record type {lr_type} at 0x{self.pos:x}")
        if self.pos != len(s):
            tail = s[self.pos:]
            if tail and all(b in (0x00, 0xFF) for b in tail):
                self._cover(self.pos, len(s))  # erased-tape fill past the trailer
                self.pos = len(s)
            else:
                raise ValueError("trailing bytes after last logical record")
        # Coverage: every stream byte belongs to exactly one parsed span.
        # (Physical-record successor bits are not a reliable LR-start signal
        # in this corpus, so framing starts are informational only.)
        covered = 0
        for span_start, span_end in sorted(self.spans):
            if span_start != covered:
                raise ValueError(f"unparsed gap at 0x{covered:x} (span starts 0x{span_start:x})")
            covered = span_end
        if covered != len(s):
            raise ValueError(f"unparsed tail at 0x{covered:x}")

    def _consult(self) -> None:
        start = self.pos
        body, end = self._cb_run(start + 2)
        if end != len(self.s) and not _plausible_lr_at(self.s, end):
            raise ValueError(f"consult at 0x{start:x} ends at non-record offset 0x{end:x}")
        self.consult.update(_consult_values(body))
        self.pos = end
        self._cover(start, end)

    def _cb_run(self, pos: int) -> tuple[bytes, int]:
        """Consume component blocks while they validate; return (body, end)."""
        s = self.s
        cur = pos
        while cur + 12 <= len(s):
            typ, rc, size = s[cur], s[cur + 1], s[cur + 2]
            if typ not in _CB_TYPES or rc not in _REP_SIZE:
                break
            end = cur + 12 + (size if rc == _RC_TEXT else _REP_SIZE[rc])
            if end > len(s):
                break
            if not _ascii(s[cur + 4:cur + 8]).strip():
                break
            cur = end
        if cur == pos:
            raise ValueError(f"empty component-block run at 0x{pos:x}")
        return s[pos:cur], cur

    def _dfsr(self) -> None:
        start = self.pos
        ebs, pos = _parse_ebs(self.s[start + 2:])
        pos += start + 2
        channels = []
        while pos + _DSB_SIZE <= len(self.s) and _valid_dsb(self.s[pos:pos + _DSB_SIZE]):
            channels.append(_parse_dsb(self.s[pos:pos + _DSB_SIZE]))
            pos += _DSB_SIZE
        if not channels:
            raise ValueError(f"DFSR at 0x{start:x} holds no valid channels")
        # What follows (frames or, rarely, another record) is resolved by
        # frame stepping, which trial-validates every boundary candidate.
        frame_size = sum(c["size"] for c in channels)
        self.frames.append({"start": start, "end": pos, "ebs": ebs,
                            "channels": channels, "frame_size": frame_size})
        self.pos = pos
        self._cover(start, pos)
        self._data_region(len(self.frames) - 1)

    def _data_region(self, idx: int) -> None:
        """Consume the frame region following a DFSR.

        The region ends at the first following framing start that
        trial-validates as a structural record (or a byte-scanned trailer
        chain, which may break PR alignment). Inside, every PR piece is
        either a 2-byte data header plus whole frames, or whole frames with
        no header; anything else fails loudly instead of shifting data.
        """
        frame = self.frames[idx]
        size = frame["frame_size"]
        if size <= 0:
            raise ValueError("DFSR frame size is zero")
        start = self.pos
        if self._is_structural(start):
            end = start  # empty region: another record follows immediately
        else:
            stops = [o for o in self.framing_starts if o > start and self._is_structural(o)]
            end = min(stops) if stops else len(self.s)
            tail = _tail_scan(self.s, start)
            if tail is not None and tail < end:
                end = tail
            if end <= start:
                raise ValueError(f"empty frame region at 0x{start:x}")
        cuts = sorted(o for o in self.framing_starts if start < o < end)
        bounds = [start] + cuts + [end]
        runs: list[tuple[int, int]] = []
        for p0, p1 in zip(bounds, bounds[1:]):
            head = self.s[p0:p0 + 2]
            if len(head) == 2 and head[0] in (0, 1) and head[1] < 128:
                body = p0 + 2
            else:
                body = p0
            if (p1 - body) % size != 0:
                raise ValueError(
                    f"frame region piece 0x{p0:x}-0x{p1:x} is not whole frames")
            runs.append((body, (p1 - body) // size))
        self.regions.append((start, end, idx, runs))
        self.pos = end
        self._cover(start, end)

    def _is_structural(self, off: int) -> bool:
        s = self.s
        if off + 2 > len(s) or s[off + 1] >= 128:
            return False
        typ = s[off]
        # A file trailer always ends its logical pass, wherever it sits;
        # tape/reel trailers must chain exactly to EOF.
        if typ == 129:
            return off + 58 <= len(s)
        if typ in (131, 133, 128, 130, 132):
            return _tail_chain_to_eof(s, off)
        if typ == 64 or typ == 34:
            return _trial_eb_prefix(s, off)
        return False

    def data_regions(self) -> list[tuple[int, int, dict[str, Any], list[tuple[int, int]]]]:
        """(data_start, data_end, dfsr, frame_runs) per logical pass."""
        return [(s, e, self.frames[i], runs) for s, e, i, runs in self.regions]


def _scan_x_runs(stream: bytes, runs: list[tuple[int, int]], frame_size: int,
                 rep: int, absent: float | None, x_unit: str) -> tuple[float | None, float | None, int]:
    """Min/max/first-channel samples over explicit frame runs (headers skipped).

    The plausibility gate runs in meters (converted when the unit is known)
    so tenth-inch/feet indices are not rejected; spans stay in native units.
    """
    if rep == _RC_F32:
        width = 4
        conv = lambda w: _from68(int.from_bytes(w, "big"))
    elif rep == 70:
        width = 4
        conv = lambda w: _from70(int.from_bytes(w, "big"))
    elif rep in (_RC_UINT, 77):
        width = 1
        conv = lambda w: int.from_bytes(w, "big")
    elif rep == 79:
        width = 2
        conv = lambda w: int.from_bytes(w, "big")
    elif rep == 73:
        width = 4
        conv = lambda w: int.from_bytes(w, "big")
    else:
        return None, None, 0
    to_m = _X_TO_M.get((x_unit or "").upper())
    lo = hi = None
    total = 0
    for base, count in runs:
        for k in range(count):
            try:
                value = conv(stream[base + k * frame_size:base + k * frame_size + width])
            except (ValueError, IndexError):
                continue
            total += 1
            if value != value or (absent is not None and value == absent):
                continue
            check = value * to_m if to_m else value
            if to_m is not None and not (-100 <= check <= 30000):
                continue
            lo = value if lo is None else min(lo, value)
            hi = value if hi is None else max(hi, value)
    if lo is None or hi is None or lo > hi:
        return None, None, total
    return lo, hi, total


def describe_lis_file(path: str) -> dict[str, Any]:
    """Header-only LIS79 describe: consult values, DFSRs, X spans.

    Returns the same contract as ``describe_dlis_file`` (logical files,
    frames, channels, well metadata) so inventory code treats LIS like DLIS.
    Only structural records plus first-channel samples are touched — no bulk
    curve data is decoded.
    """
    with open(path, "rb") as handle:
        data = handle.read()
    if len(data) < 16:
        raise RuntimeError(f"File too small to be LIS: {path}")
    stream, framing_starts = _assemble(data)
    walk = _LisWalk(stream, framing_starts)
    walk.run()

    consult = walk.consult
    well = consult.get("WN") or consult.get("WELL") or None
    absent_default = -999.25
    logical = {"index": 0, "id": consult.get("WN") or None, "frames": []}
    for i, (data_start, data_end, frame, runs) in enumerate(walk.data_regions()):
        channels = frame["channels"]
        first = channels[0]
        try:
            absent_raw = frame["ebs"].get(12)
            absent = float(absent_raw) if absent_raw is not None else absent_default
        except (TypeError, ValueError):
            absent = absent_default
        if first["rep"] in (_RC_F32, _RC_UINT, 70, 73, 77, 79) and first["samples"] == 1:
            x_min, x_max, n_frames = _scan_x_runs(stream, runs, frame["frame_size"],
                                                 first["rep"], absent, first["unit"])
        else:
            x_min, x_max, n_frames = None, None, sum(n for _, n in runs)
        x_unit = (first["unit"] or "").upper()
        depth_indexed = x_unit in _DEPTH_UNITS
        logical["frames"].append({
            "name": f"LIS-PASS-{i + 1}",
            "logical_file": 0,
            "index_type": "depth" if depth_indexed else ("time" if x_unit else None),
            "index_channel": first["mnemonic"],
            "index_unit": first["unit"],
            "index_min": x_min,
            "index_max": x_max,
            "depth_indexed": depth_indexed,
            "channel_count": len(channels),
            "x_span_frames": n_frames,
            "channels": [{"name": c["mnemonic"], "unit": c["unit"],
                          "description": None, "tool": None} for c in channels],
        })
    if not logical["frames"]:
        raise RuntimeError("No data-format records were found: {path}")
    first_indexed = next((f for f in logical["frames"] if f["depth_indexed"]),
                         logical["frames"][0])
    return {
        "file_type": "lis",
        "logical_files": [logical],
        "suggested_logical_file": 0,
        "suggested_frame": first_indexed["name"],
        "well_metadata": {
            "WELL": well,
            "UWI": "",
            "COMP": consult.get("CN") or "",
            "FLD": consult.get("FLD") or "",
            "CTRY": consult.get("CTRY") or "",
            "STRT": first_indexed["index_min"] if first_indexed["index_min"] is not None else 0.0,
            "STOP": first_indexed["index_max"] if first_indexed["index_max"] is not None else 0.0,
            "STEP": None,
            "STRT_UNIT": first_indexed["index_unit"] or "",
            "NULL": absent_default,
        },
        "header_only": True,
        "warnings": [],
        "errors": [],
    }
