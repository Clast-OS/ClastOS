from pathlib import Path

from services.user_nodes import subprocess_runner
from tests.test_user_nodes_registry import _write_node
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_user_node_run_executes_active_node(workflow_client, tmp_path, monkeypatch):
    root = tmp_path / "global_nodes"
    _write_node(root / "vsh", "vshale_user", name="Vshale", body=(
        "def run(context, inputs, params):\n"
        "    values = inputs['gr']['values']\n"
        "    return {'curves': [{'name': 'VSH', 'values': values, 'unit': 'v/v'}],"
        " 'summary': {'unit_system': context['unit_system'], 'gr_min': params['gr_min']}}\n"
    ))
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(root))

    res = workflow_client.post("/user-nodes/vshale_user/run", json={
        "context": {"unit_system": "m"},
        "inputs": {"gr ": {"values": [0.1, 0.2]}},
        "params": {"gr_min ": 10},
    })

    assert res.status_code == 200
    assert res.json()["status"] == "done"
    assert res.json()["outputs"]["curves"][0]["values"] == [0.1, 0.2]


def test_user_node_run_captures_print_output(workflow_client, tmp_path, monkeypatch):
    root = tmp_path / "global_nodes"
    _write_node(root / "log", "log_run", name="Log Run", body=(
        "def run(context, inputs, params):\n"
        "    print('hello from python')\n"
        "    return {'summary': {'ok': True}}\n"
    ))
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(root))
    res = workflow_client.post("/user-nodes/log_run/run", json={})
    assert res.status_code == 200
    assert res.json()["console"] == "hello from python"


def test_user_node_run_returns_traceback(workflow_client, tmp_path, monkeypatch):
    root = tmp_path / "global_nodes"
    _write_node(root / "bad", "bad_run", name="Bad Run", body=(
        "def run(context, inputs, params):\n"
        "    raise RuntimeError('boom')\n"
    ))
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(root))

    res = workflow_client.post("/user-nodes/bad_run/run", json={})

    assert res.status_code == 200
    assert res.json()["status"] == "error"
    assert "RuntimeError: boom" in res.json()["traceback"]


def test_user_node_run_reports_missing_input_keys(workflow_client, tmp_path, monkeypatch):
    root = tmp_path / "global_nodes"
    _write_node(root / "bad", "bad_input", name="Bad Input", body=(
        "def run(context, inputs, params):\n"
        "    return {'summary': {'samples': len(inputs['sp']['values'])}}\n"
    ))
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(root))

    res = workflow_client.post("/user-nodes/bad_input/run", json={"inputs": {"gr": {"values": [1]}}})

    assert res.status_code == 200
    assert "missing input `sp`" in res.json()["traceback"]
    assert "Available inputs: gr" in res.json()["traceback"]


def test_user_node_run_rejects_inactive_node(workflow_client, tmp_path, monkeypatch):
    root = tmp_path / "global_nodes"
    _write_node(root / "draft", "draft", name="Draft", active=False)
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(root))

    res = workflow_client.post("/user-nodes/draft/run", json={})

    assert res.status_code == 400
    assert "inactive" in res.json()["detail"]


def test_user_node_runner_reuses_warm_worker(tmp_path, monkeypatch):
    script = tmp_path / "logic.py"
    script.write_text("def run(context, inputs, params):\n    return {'summary': {'ok': True}}\n", encoding="utf-8")
    subprocess_runner.close_python_workers()
    original = subprocess_runner.subprocess.Popen
    starts = 0

    def tracked_popen(*args, **kwargs):
        nonlocal starts
        starts += 1
        return original(*args, **kwargs)

    monkeypatch.setattr(subprocess_runner.subprocess, "Popen", tracked_popen)
    first = subprocess_runner.run_python(str(script), "run", {}, 1)
    second = subprocess_runner.run_python(str(script), "run", {}, 1)
    subprocess_runner.close_python_workers()

    assert first["status"] == "done"
    assert second["status"] == "done"
    assert starts == 1


def test_user_node_runner_reuses_loaded_module(tmp_path):
    counter = tmp_path / "count.txt"
    script = tmp_path / "logic.py"
    script.write_text(
        "from pathlib import Path\n"
        f"COUNT = Path({str(counter)!r})\n"
        "current = int(COUNT.read_text() or '0') if COUNT.exists() else 0\n"
        "COUNT.write_text(str(current + 1), encoding='utf-8')\n"
        "def run(context, inputs, params):\n"
        "    return {'summary': {'ok': True}}\n",
        encoding="utf-8",
    )
    subprocess_runner.close_python_workers()
    first = subprocess_runner.run_python(str(script), "run", {}, 1)
    second = subprocess_runner.run_python(str(script), "run", {}, 1)
    subprocess_runner.close_python_workers()

    assert first["status"] == "done"
    assert second["status"] == "done"
    assert counter.read_text(encoding="utf-8") == "1"


def test_user_node_runner_warm_preloads_module(tmp_path):
    counter = tmp_path / "warm_count.txt"
    script = tmp_path / "logic.py"
    script.write_text(
        "from pathlib import Path\n"
        f"COUNT = Path({str(counter)!r})\n"
        "current = int(COUNT.read_text() or '0') if COUNT.exists() else 0\n"
        "COUNT.write_text(str(current + 1), encoding='utf-8')\n"
        "def run(context, inputs, params):\n"
        "    return {'summary': {'ok': True}}\n",
        encoding="utf-8",
    )
    subprocess_runner.close_python_workers()
    warmed = subprocess_runner.warm_python(str(script), "run", 1)
    result = subprocess_runner.run_python(str(script), "run", {}, 1)
    subprocess_runner.close_python_workers()

    assert warmed["status"] == "done"
    assert result["status"] == "done"
    assert counter.read_text(encoding="utf-8") == "1"


def test_user_node_timeout_kills_worker(tmp_path):
    script = tmp_path / "hang.py"
    script.write_text(
        "def run(context, inputs, params):\n"
        "    import time\n"
        "    time.sleep(30)\n"
        "    return {'summary': {'ok': True}}\n",
        encoding="utf-8",
    )
    client = subprocess_runner._WorkerClient(str(script), "run")
    try:
        result = client.run({}, timeout_seconds=0.3)
        assert result["status"] == "error"
        assert "timed out" in result["traceback"]
        # Regression: the runaway worker must be reaped, not left running.
        assert client._proc is None
    finally:
        client.close()
