from agent.tools import get_tools, get_tools_for_domain

FULL_TOOL_COUNT = len(get_tools())

TOOL_COUNTS = {
    "sop": 15,
    "petrophysics": 20,
    "data": 22,
    "canvas": 6,
    "admin": 31,
    "chat": 10,
}


def test_get_tools_for_domain_valid_counts():
    for domain, expected in TOOL_COUNTS.items():
        actual = len(get_tools_for_domain(domain))
        assert actual == expected, f"{domain}: expected {expected}, got {actual}"


def test_get_tools_for_domain_unknown_falls_back_to_full():
    for domain in ("", "bogus", "data.", "Petrophysics\n"):
        tools = get_tools_for_domain(domain)
        assert len(tools) == FULL_TOOL_COUNT, f"domain={domain!r}"
