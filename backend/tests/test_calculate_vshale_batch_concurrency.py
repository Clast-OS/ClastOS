from contextlib import contextmanager

from services.petrophysics_operator import VshaleWellResult, calculate_vshale


def test_calculate_vshale_uses_fresh_connection_per_well(monkeypatch):
    opened = []

    @contextmanager
    def fake_project_connection():
        conn = {"id": len(opened)}
        opened.append(conn)
        yield conn

    monkeypatch.setattr("services.petrophysics_operator.service._project_connection", fake_project_connection)
    monkeypatch.setattr(
        "services.petrophysics_operator.service.requested_wells",
        lambda _conn, _project_id, _tokens: ({"w1": "A-1", "w2": "B-1"}, []),
    )
    monkeypatch.setattr(
        "services.petrophysics_operator.service.available_targets",
        lambda _conn, _project_id: {
            "w1": {"well_id": "w1", "well_name": "A-1"},
            "w2": {"well_id": "w2", "well_name": "B-1"},
        },
    )
    used = []

    def fake_execute(conn, target, _data):
        used.append((conn["id"], target["well_id"]))
        return VshaleWellResult(
            well_name=target["well_name"],
            dataset_name="Vsh_Results",
            method="linear",
            gr_min_used=10,
            gr_max_used=100,
            point_count=5,
        )

    monkeypatch.setattr("services.petrophysics_operator.service.execute_target", fake_execute)
    summary = calculate_vshale("project-1", {"gr_min": 10, "gr_max": 100, "well_ids": ["all"]})
    assert summary.status == "success"
    assert opened[0]["id"] == 0
    assert used == [(1, "w1"), (2, "w2")]
