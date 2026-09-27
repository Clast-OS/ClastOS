"""Inventory intents: contract rules, deterministic compilation, and auditability.

Every test here runs against a real DuckDB project database so the compiler is
exercised through the same catalog the product uses (tests.workflow_fixtures
supplies the fixture).
"""
import json

import pytest

from database.connection import get_db
from services.digital_log_inventory import persist_log_semantics, probe_log_structure
from services.intents import (
    activate_intent,
    compile_intent,
    execute_intent,
    get_intent_spec,
    intent_summaries,
    list_invalid_intents,
    list_intents,
    preview_intent,
    save_intent,
)
from services.intents.models import parse_intent
from services.inventory_catalog import persist_probe, persist_scan
from services.log_families import families_for, family_evidence, list_log_families
from tests.workflow_fixtures import workflow_client  # noqa: F401


def _las(well: str, curves: dict[str, tuple[str, str]], start=1000, stop=2000) -> str:
    lines = [
        "~W",
        f"STRT .s {start} : START DATA",
        f"STOP .s {stop} : STOP DATA",
        "NULL . -999.25 : NULL VALUE",
        f"WELL . {well} : WELL",
        "~C",
        "DEPT .s : Depth",
    ]
    for mnemonic, (unit, description) in curves.items():
        lines.append(f"{mnemonic} .{unit} : {description}")
    lines.append("~A")
    for depth, _ in zip(range(start, stop, 10), curves):
        lines.append(f"{depth} " + " ".join("1" for _ in curves))
    return "\n".join(lines) + "\n"


TRIPLE = {
    "GR": ("GAPI", "Gamma Ray"),
    "DEN": ("G/C3", "Bulk Density"),
    "NPHI": ("V/V", "Neutron Porosity"),
    "RT": ("OHMM", "Resistivity Deep"),
}
ACOUSTIC = {
    "GR": ("GAPI", "Gamma Ray"),
    "DT": ("US/F", "Sonic Transit Time"),
}
CORE_ONLY = {"GR": ("GAPI", "Gamma Ray")}


def _seed_archive(root, files):
    root.mkdir(parents=True, exist_ok=True)
    rows = []
    for name, text in files.items():
        (root / name).write_text(text, encoding="utf-8")
        rows.append({"path": name, "ext": name.rsplit(".", 1)[-1],
                     "size": len(text), "mtime": 1.0})
    return rows


def _ingest(root_name, files, tmp_path):
    """Write LAS files, scan them into the catalog, and persist per-curve semantics."""
    root = tmp_path / root_name
    rows = _seed_archive(root, files)
    with get_db.locked_connection() as conn:
        persist_scan(conn, str(root), rows)
    from services.inventory_catalog import search_assets
    with get_db.locked_connection() as conn:
        assets = search_assets(conn, limit=200)
    for asset in assets:
        if asset["extension"] != "las":
            continue
        probe = probe_log_structure(str(root / asset["path"]))
        probe["path"] = asset["path"]
        with get_db.locked_connection() as conn:
            persist_probe(conn, asset["asset_id"], probe)
            persist_log_semantics(conn, asset["asset_id"], probe)
    return root


# --- contract ---------------------------------------------------------------

def test_contract_rejects_document_evidence_being_loaded():
    payload = {
        "id": "core-load", "name": "Load core", "action": "load",
        "targets": [{"kind": "evidence_topic", "codes": ["core_data"]}],
    }
    with pytest.raises(ValueError) as excinfo:
        parse_intent(payload)
    assert "not loaded" in str(excinfo.value)


def test_contract_allows_document_evidence_to_be_staged():
    spec = parse_intent({
        "id": "core-stage", "name": "Stage core", "action": "stage",
        "targets": [{"kind": "evidence_topic", "codes": ["core_data", "facies"]}],
    })
    assert spec.allows_write() is True
    assert spec.evidence_topics() == ["core_data", "facies"]


@pytest.mark.parametrize("payload, expected", [
    ({"id": "Bad Id", "name": "x", "targets": [{"kind": "measurement", "codes": ["gr"]}]},
     "lowercase letters"),
    ({"id": "x", "name": "x", "targets": [{"kind": "log_family", "codes": ["telepathy"]}]},
     "Unknown log telepathy"),
    ({"id": "x", "name": "x", "targets": [{"kind": "evidence_topic", "codes": ["karst"]}]},
     "Unknown document topic"),
    ({"id": "x", "name": "x", "targets": [{"kind": "measurement", "codes": ["gr"]}],
      "sources": {"extensions": ["las"], "exclude_extensions": ["las"]}}, "both included and excluded"),
    ({"id": "x", "name": "x", "targets": [{"kind": "measurement", "codes": ["gr"]}],
      "constraints": {"depth_from": 3000, "depth_to": 1000}}, "must not be above"),
    ({"id": "x", "name": "x", "targets": []}, "at least one item"),
])
def test_contract_errors_are_plain_english(payload, expected):
    with pytest.raises(ValueError) as excinfo:
        parse_intent(payload)
    message = str(excinfo.value)
    assert expected in message
    assert "ValidationError" not in message
    assert "traceback" not in message.lower()


def test_normalisation_of_extensions_and_wells():
    spec = parse_intent({
        "id": "x", "name": "X",
        "sources": {"extensions": [".LAS", " dlis "]},
        "targets": [{"kind": "measurement", "codes": ["gr"]}],
    })
    assert spec.sources.extensions == ["las", "dlis"]
    assert spec.scope.targets_all() is True


# --- log families -----------------------------------------------------------

def test_log_families_detect_by_measurement_and_tool():
    assert "acoustic_sonic" in families_for({"sonic_dt"})
    assert "magnetic_resonance" in families_for({"t1_lor_log"})
    assert "elemental_capture" in families_for({"th", "k"})
    assert "nuclear" in families_for({"gamma_ray"})


def test_log_family_short_tokens_do_not_match_inside_longer_words():
    # 'k' must not light up porosity_index, and 'ca' must not light up carbonate
    found = families_for({"porosity_index", "carbonate_content"})
    assert "elemental_capture" not in found
    assert "spectral_gamma_neutron" not in found


def test_log_family_evidence_is_auditable():
    evidence = family_evidence({"sonic_dt", "gamma_ray"}, "acoustic_sonic")
    assert evidence == ["sonic_dt"]


def test_log_family_vocabulary_is_id_addressable():
    ids = {item["id"] for item in list_log_families()}
    assert {"acoustic_sonic", "magnetic_resonance", "elemental_capture"} <= ids


# --- compilation ------------------------------------------------------------

def test_measurement_intent_matches_wells_and_reports_the_gap(tmp_path, workflow_client):
    root = _ingest("archive", {
        "15_9-F-1.las": _las("15/9-F-1 A", TRIPLE),
        "15_9-F-2.las": _las("15/9-F-2 A", CORE_ONLY),
    }, tmp_path)
    spec = parse_intent({
        "id": "porosity-suite", "name": "Porosity suite", "action": "load",
        "on_shortfall": "partial_load",
        "sources": {"root": str(root), "extensions": ["las"]},
        "targets": [
            {"kind": "measurement",
             "codes": ["bulk_density", "neutron_porosity", "gamma_ray",
                       "resistivity_deep"],
             "match": "all"},
        ],
    })
    with get_db.locked_connection() as conn:
        plan = compile_intent(conn, spec)
    wells = {row["well"]: row for row in plan["wells"]}
    assert "15/9-F-1 A" in wells
    assert wells["15/9-F-1 A"]["measurement_count"] >= 4
    # partial_load: the well that only carries GR still stays in scope, and the
    # three measurements it lacks are named rather than left to be discovered.
    assert "15/9-F-2 A" in wells
    gaps = {row["well"]: row["missing"] for row in plan["shortfalls"]}
    assert gaps["15/9-F-2 A"] == ["bulk_density", "neutron_porosity", "resistivity_deep"]
    assert "15/9-F-1 A" not in gaps
    assert plan["summary"]["wells_with_shortfall"] == 1
    assert plan["status"] == "ready"


def test_strict_shortfall_moves_partially_matched_wells_to_exceptions(tmp_path, workflow_client):
    root = _ingest("archive", {
        "15_9-F-1.las": _las("15/9-F-1 A", TRIPLE),
        "15_9-F-2.las": _las("15/9-F-2 A", CORE_ONLY),
    }, tmp_path)
    base = {
        "id": "porosity-suite", "name": "Porosity suite", "action": "load",
        "sources": {"root": str(root), "extensions": ["las"]},
        "targets": [{"kind": "measurement",
                     "codes": ["bulk_density", "neutron_porosity", "gamma_ray",
                               "resistivity_deep"],
                     "match": "all"}],
    }
    with get_db.locked_connection() as conn:
        partial = compile_intent(conn, parse_intent({**base, "on_shortfall": "partial_load"}))
        strict = compile_intent(conn, parse_intent({**base, "on_shortfall": "exclude"}))
    assert strict["summary"]["wells_matched"] < partial["summary"]["wells_matched"]
    strict_wells = {row["well"] for row in strict["exceptions"]}
    assert "15/9-F-2 A" in strict_wells
    strict_reasons = {row["well"]: row["reason"] for row in strict["exceptions"]}
    assert "Missing" in strict_reasons["15/9-F-2 A"]
    assert "resistivity_deep" in strict_reasons["15/9-F-2 A"]
    # under partial_load the same well is kept, so it is not an exception at all
    assert "15/9-F-2 A" not in {row["well"] for row in partial["exceptions"]}


def test_absent_member_of_an_any_target_is_a_note_not_a_blocker(tmp_path, workflow_client):
    """Asking for "any resistivity" and finding only deep resistivity is a success.

    Blocking here would make the intent layer refuse the exact request it exists
    to serve, so an absent member is reported and the run proceeds.
    """
    root = _ingest("archive", {"15_9-F-1.las": _las("15/9-F-1 A", TRIPLE)}, tmp_path)
    spec = parse_intent({
        "id": "any-resistivity", "name": "Any resistivity", "action": "load",
        "sources": {"root": str(root), "extensions": ["las"]},
        "targets": [{"kind": "measurement",
                     "codes": ["resistivity_deep", "resistivity_medium", "resistivity_shallow"],
                     "match": "any"}],
    })
    with get_db.locked_connection() as conn:
        plan = compile_intent(conn, spec)
    assert plan["status"] == "ready"
    assert plan["blockers"] == []
    assert any("resistivity_medium" in note for note in plan["notes"])
    assert plan["summary"]["measurements_matched"] == 1


def test_execute_reports_a_summary_even_when_blocked(tmp_path, workflow_client):
    save_intent(parse_intent({
        "id": "blocked-summary", "name": "Blocked", "action": "load",
        "sources": {"root": str(tmp_path / "missing")},
        "targets": [{"kind": "measurement", "codes": ["gamma_ray"]}],
    }))
    with get_db.locked_connection() as conn:
        result = execute_intent(conn, "blocked-summary")
    assert result["status"] == "blocked"
    assert result["dispatched"] == []
    assert result["summary"].startswith("Nothing ran:")
    assert "folder" in result["summary"]


def test_neutron_porosity_request_matches_a_neutron_log(tmp_path, workflow_client):
    """NPHI carries ``neutron_porosity``, so asking for it must match."""
    root = _ingest("archive", {"15_9-F-1.las": _las("15/9-F-1 A", TRIPLE)}, tmp_path)
    spec = parse_intent({
        "id": "nphi", "name": "Neutron", "action": "load",
        "sources": {"root": str(root), "extensions": ["las"]},
        "targets": [{"kind": "measurement", "codes": ["neutron_porosity"], "match": "all"}],
    })
    with get_db.locked_connection() as conn:
        plan = compile_intent(conn, spec)
    assert plan["summary"]["wells_matched"] == 1
    assert plan["exceptions"] == []
    assert [m["measurement"] for m in plan["measurements"]] == ["neutron_porosity"]


def test_a_different_porosity_code_is_never_substituted(tmp_path, workflow_client):
    """Asking for interpreted total porosity must not be answered with neutron.

    ``porosity`` and ``neutron_porosity`` are different measurements. A matcher
    loose enough to treat one as the other would quietly load the wrong curve,
    which is the failure the whole intent layer exists to prevent.
    """
    root = _ingest("archive", {"15_9-F-1.las": _las("15/9-F-1 A", TRIPLE)}, tmp_path)
    spec = parse_intent({
        "id": "total-porosity", "name": "Total porosity", "action": "load",
        "sources": {"root": str(root), "extensions": ["las"]},
        "targets": [{"kind": "measurement", "codes": ["porosity"], "match": "all"}],
    })
    with get_db.locked_connection() as conn:
        plan = compile_intent(conn, spec)
    assert plan["status"] == "blocked"
    assert plan["wells"] == []
    assert plan["exceptions"] and plan["exceptions"][0]["reason"]


def test_extension_filter_excludes_dlis_and_keeps_las(tmp_path, workflow_client):
    root = _ingest("archive", {
        "15_9-F-1.las": _las("15/9-F-1 A", TRIPLE),
        "15_9-F-1.dlis": "not a real dlis",
    }, tmp_path)
    spec = parse_intent({
        "id": "las-only", "name": "LAS only", "action": "load",
        "sources": {"root": str(root), "extensions": ["las"], "exclude_extensions": ["dlis"]},
        "targets": [{"kind": "measurement", "codes": ["gamma_ray"], "match": "any"}],
    })
    with get_db.locked_connection() as conn:
        plan = compile_intent(conn, spec)
    assert plan["summary"]["files_selected"] >= 1
    assert set(plan["wells"][0]["source_formats"]) <= {"las"}


def test_log_family_intent_reports_without_writing(tmp_path, workflow_client):
    root = _ingest("archive", {"15_9-F-1.las": _las("15/9-F-1 A", ACOUSTIC)}, tmp_path)
    spec = parse_intent({
        "id": "acoustic", "name": "Acoustic search", "action": "report",
        "sources": {"root": str(root)},
        "targets": [{"kind": "log_family", "codes": ["acoustic_sonic"], "match": "any"}],
    })
    with get_db.locked_connection() as conn:
        plan = compile_intent(conn, spec)
    assert plan["summary"]["log_families_matched"] == 1
    assert plan["wells"][0]["special_logs"]
    assert plan["summary"]["writes_to_project"] is False
    families = {row["log_family"] for row in plan["log_families"]}
    assert families == {"acoustic_sonic"}


def test_unknown_measurement_blocks_with_plain_english(tmp_path, workflow_client):
    root = _ingest("archive", {"15_9-F-1.las": _las("15/9-F-1 A", TRIPLE)}, tmp_path)
    spec = parse_intent({
        "id": "bogus", "name": "Bogus", "action": "load",
        "sources": {"root": str(root)},
        "targets": [{"kind": "measurement", "codes": ["not_a_measurement"]}],
    })
    with get_db.locked_connection() as conn:
        plan = compile_intent(conn, spec)
    assert plan["status"] == "blocked"
    assert "not_a_measurement" in plan["blockers"][0]
    assert "Traceback" not in json.dumps(plan)


def test_missing_root_blocks_with_plain_english(tmp_path, workflow_client):
    spec = parse_intent({
        "id": "no-root", "name": "No root", "action": "report",
        "sources": {},
        "targets": [{"kind": "measurement", "codes": ["gamma_ray"]}],
    })
    with get_db.locked_connection() as conn:
        plan = compile_intent(conn, spec)
    assert plan["status"] == "blocked"
    assert any("folder" in blocker for blocker in plan["blockers"])


def test_depth_constraint_filters_wells(tmp_path, workflow_client):
    root = _ingest("archive", {"15_9-F-1.las": _las("15/9-F-1 A", TRIPLE, 1000, 2000)}, tmp_path)
    base = {
        "id": "deep", "name": "Deep", "action": "load",
        "sources": {"root": str(root), "extensions": ["las"]},
        "targets": [{"kind": "measurement", "codes": ["gamma_ray"], "match": "any"}],
    }
    with get_db.locked_connection() as conn:
        shallow = compile_intent(conn, parse_intent(base))
        deep = compile_intent(conn, parse_intent({**base, "constraints": {"depth_from": 5000}}))
    assert deep["summary"]["wells_matched"] < shallow["summary"]["wells_matched"]


def test_well_scope_filter_narrows_the_plan(tmp_path, workflow_client):
    root = _ingest("archive", {
        "15_9-F-1.las": _las("15/9-F-1 A", TRIPLE),
        "15_9-F-2.las": _las("15/9-F-2 A", TRIPLE),
    }, tmp_path)
    spec = parse_intent({
        "id": "one-well", "name": "One well", "action": "report",
        "sources": {"root": str(root), "extensions": ["las"]},
        "scope": {"wells": ["15/9-F-1 A"]},
        "targets": [{"kind": "measurement", "codes": ["gamma_ray"], "match": "any"}],
    })
    with get_db.locked_connection() as conn:
        plan = compile_intent(conn, spec)
    assert [row["well"] for row in plan["wells"]] == ["15/9-F-1 A"]


# --- execute / registry -----------------------------------------------------

def test_report_action_dispatches_nothing(tmp_path, workflow_client):
    root = _ingest("archive", {"15_9-F-1.las": _las("15/9-F-1 A", TRIPLE)}, tmp_path)
    save_intent(parse_intent({
        "id": "report-only", "name": "Report only", "action": "report",
        "sources": {"root": str(root), "extensions": ["las"]},
        "targets": [{"kind": "measurement", "codes": ["gamma_ray"], "match": "any"}],
    }))
    with get_db.locked_connection() as conn:
        result = execute_intent(conn, "report-only")
    assert result["status"] == "done"
    assert result["dispatched"] == []
    assert "Nothing was written" in result["summary"]


def test_load_action_dispatches_but_never_commits(tmp_path, workflow_client):
    root = _ingest("archive", {"15_9-F-1.las": _las("15/9-F-1 A", TRIPLE)}, tmp_path)
    save_intent(parse_intent({
        "id": "load-suite", "name": "Load suite", "action": "load",
        "sources": {"root": str(root), "extensions": ["las"]},
        "targets": [{"kind": "measurement", "codes": ["gamma_ray"], "match": "any"}],
    }))
    with get_db.locked_connection() as conn:
        result = execute_intent(conn, "load-suite")
    assert result["status"] == "done"
    assert result["dispatched"]
    for row in result["dispatched"]:
        assert row["needs_commit"] is True
    assert "explicit" in result["summary"]


def test_blocked_intent_never_dispatches(tmp_path, workflow_client):
    save_intent(parse_intent({
        "id": "blocked-one", "name": "Blocked", "action": "load",
        "sources": {"root": str(tmp_path / "does-not-exist")},
        "targets": [{"kind": "measurement", "codes": ["gamma_ray"]}],
    }))
    with get_db.locked_connection() as conn:
        result = execute_intent(conn, "blocked-one")
    assert result["status"] == "blocked"
    assert result["dispatched"] == []


def test_preview_of_unknown_intent_is_not_found(tmp_path, workflow_client):
    with get_db.locked_connection() as conn:
        plan = preview_intent(conn, "no-such-intent")
    assert plan["status"] == "not_found"
    assert plan["blockers"]


def test_project_intent_overrides_seed_by_id(tmp_path, workflow_client):
    save_intent(parse_intent({
        "id": "search-acoustic-mr", "name": "My acoustic search", "action": "report",
        "sources": {},
        "targets": [{"kind": "log_family", "codes": ["acoustic_sonic"]}],
    }))
    rows = list_intents()
    assert [row["id"] for row in rows].count("search-acoustic-mr") == 1
    assert get_intent_spec("search-acoustic-mr").name == "My acoustic search"


def test_activate_intent_round_trips(tmp_path, workflow_client):
    assert activate_intent("load-porosity-suite")["status"] == "active"
    assert activate_intent(None)["status"] == "cleared"
    with pytest.raises(ValueError):
        activate_intent("never-heard-of-it")


def test_invalid_intent_file_is_reported_not_silently_dropped(tmp_path, workflow_client,
                                                            monkeypatch):
    from services.intents import paths as intent_paths
    from services.intents import registry as intent_registry

    root = tmp_path / "Intents"
    root.mkdir(parents=True, exist_ok=True)
    (root / "broken.intent.json").write_text("{ not json", encoding="utf-8")
    monkeypatch.setattr(intent_paths, "library_roots", lambda: [("project", root)])
    monkeypatch.setattr(intent_registry, "library_roots", lambda: [("project", root)])
    assert list_intents() == []
    problems = list_invalid_intents()
    assert problems and problems[0]["scope"] == "project"


def test_seed_intents_are_discoverable_and_valid():
    ids = {row["id"] for row in list_intents()}
    assert {"load-porosity-suite", "search-acoustic-mr", "search-elemental-core"} <= ids
    assert list_invalid_intents() == []
    summaries = {row["id"]: row for row in intent_summaries()}
    assert summaries["search-acoustic-mr"]["action"] == "report"
    assert summaries["load-porosity-suite"]["action"] == "load"


# --- agent wiring -----------------------------------------------------------

def test_intent_tools_are_registered_in_data_and_chat(workflow_client):
    from agent.tools import get_tools_for_domain

    for domain in ("data", "chat"):
        names = {tool.name for tool in get_tools_for_domain(domain)}
        assert {"list_intents", "get_intent", "get_active_intent",
                "preview_inventory_intent", "execute_inventory_intent"} <= names


def test_execute_intent_tool_is_approval_gated(workflow_client):
    from tests.agent_tool_runtime import tool_kind

    assert tool_kind("execute_inventory_intent") == "operator"
    from agent.tools import get_tools

    execute = {tool.name: tool for tool in get_tools()}["execute_inventory_intent"]
    assert execute.requires_approval is True


def test_list_and_preview_intent_tools(workflow_client):
    from tests.agent_tool_runtime import invoke_tool

    listed = invoke_tool("list_intents", {})["intents"]
    assert any(row["id"] == "search-acoustic-mr" for row in listed)
    detail = invoke_tool("get_intent", {"intent_id": "search-acoustic-mr"})
    assert detail["spec"]["action"] == "report"
    assert invoke_tool("get_active_intent", {})["active"] is None


def test_preview_tool_falls_back_to_the_active_intent(tmp_path, workflow_client):
    from tests.agent_tool_runtime import invoke_tool

    root = _ingest("archive", {"15_9-F-1.las": _las("15/9-F-1 A", TRIPLE)}, tmp_path)
    save_intent(parse_intent({
        "id": "active-one", "name": "Active one", "action": "report",
        "sources": {"root": str(root), "extensions": ["las"]},
        "targets": [{"kind": "measurement", "codes": ["gamma_ray"], "match": "any"}],
    }))
    activate_intent("active-one")
    plan = invoke_tool("preview_inventory_intent", {})
    assert plan["intent"]["id"] == "active-one"
    assert plan["summary"]["wells_matched"] >= 1
    activate_intent(None)


def test_active_intent_is_injected_into_the_prompt(workflow_client):
    from agent.system_prompt import build_intent_context

    assert build_intent_context() == ""
    activate_intent("load-porosity-suite")
    try:
        text = build_intent_context()
        assert "load-porosity-suite" in text
        assert "action=load" in text
        assert "gamma_ray" in text
    finally:
        activate_intent(None)


def test_scoped_intake_skill_is_discoverable(workflow_client):
    from services.skills import get_skill

    skill = get_skill("scoped-intake")
    assert skill is not None
    assert skill["track"] == "inventory"
    assert "preview_inventory_intent" in skill["uses_tools"]
    assert "get_active_intent" in skill["uses_tools"]


def test_node_bearing_sop_is_not_executed_without_approval(workflow_client, tmp_path):
    """A slash command resolving to a writing SOP must go back through the model."""
    from agent.slash_dispatch import dispatch_slash

    from services.sops.registry import list_sops

    sop_root = tmp_path / "workflow_project" / "UserSOPs"
    sop_root.mkdir(parents=True, exist_ok=True)
    (sop_root / "writing.sop.json").write_text(
        '{"id": "writing", "aliases": ["/writing"], "intent": "write",'
        ' "allowed_nodes": ["built_in:vshale"], "allowed_skills": []}',
        encoding="utf-8",
    )
    assert any(row["id"] == "writing" for row in list_sops())
    with get_db.locked_connection() as conn:
        result = dispatch_slash(conn, "/writing")
    assert result["status"] == "needs_agent"
    assert result["tool_name"] is None
    assert "approval" in result["assistant"].lower()


def test_guidance_only_sop_still_runs_in_process(workflow_client):
    """The existing guidance SOPs must not regress to a model turn."""
    from agent.slash_dispatch import dispatch_slash

    with get_db.locked_connection() as conn:
        result = dispatch_slash(conn, "/new-field-intake")
    assert result["status"] == "done"
    assert result["tool_name"] == "execute_sop_plan"
