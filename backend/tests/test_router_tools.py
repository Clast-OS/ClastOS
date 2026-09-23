from agent.tools import get_tools, get_tools_for_domain

FULL_TOOL_COUNT = len(get_tools())

# Domain routing narrows the full toolset; membership per domain is the
# contract, not a count that breaks on every tool addition.
DOMAIN_REQUIRED_TOOLS = {
    "sop": {"execute_sop_plan", "preview_sop_plan", "list_sops", "get_coverage_matrix", "list_wells"},
    "petrophysics": {"execute_sop_plan", "open_crossplot", "open_histogram"},
    "data": {"get_coverage_matrix", "list_wells", "analyze_las", "commit_log", "load_files_from_folder", "inventory_dlis_holdings", "get_skill"},
    "canvas": {"list_canvases", "create_canvas", "add_curve_to_canvas"},
    "admin": {"get_project_inventory", "delete_well", "store_vault_file", "create_zone_dataset", "switch_view"},
    "chat": {"get_coverage_matrix", "inventory_dlis_holdings", "get_skill"},
}


def test_get_tools_for_domain_valid_counts():
    for domain, required in DOMAIN_REQUIRED_TOOLS.items():
        tools = get_tools_for_domain(domain)
        names = {tool.name for tool in tools}
        missing = required - names
        assert not missing, f"{domain}: missing {sorted(missing)}"
        assert len(tools) < FULL_TOOL_COUNT, f"{domain}: not narrowed"


def test_get_tools_for_domain_unknown_falls_back_to_full():
    for domain in ("", "bogus", "data.", "Petrophysics\n"):
        tools = get_tools_for_domain(domain)
        assert len(tools) == FULL_TOOL_COUNT, f"domain={domain!r}"
