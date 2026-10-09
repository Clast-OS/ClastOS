import main


def test_startup_skips_background_tasks_when_disabled(monkeypatch):
    calls = {"pwls": 0, "janitor": 0, "stop": 0}
    monkeypatch.setenv("CLASTOS_DISABLE_BACKGROUND_TASKS", "1")
    monkeypatch.setattr(main.get_db, "initialize", lambda *_a, **_k: None)
    monkeypatch.setattr(main.get_db, "close", lambda: None)
    monkeypatch.setattr(main, "sync_pwls_in_background", lambda *_a, **_k: calls.__setitem__("pwls", calls["pwls"] + 1))
    monkeypatch.setattr(main, "start_janitor", lambda *_a, **_k: calls.__setitem__("janitor", calls["janitor"] + 1))

    class _Orchestrator:
        async def stop(self):
            calls["stop"] += 1

    monkeypatch.setattr(main, "get_orchestrator", lambda: _Orchestrator())
    
    async def run_test():
        # Lifespan needs a real app since the MCP mount swap iterates
        # app.routes; None stopped working when the fresh-per-entry
        # MCP sub-app landed. Lifespan restores the previous mount on
        # exit, so this entry cannot strand other tests sharing the
        # process on an exited session manager.
        async with main.lifespan(main.app):
            pass
            
    import asyncio
    asyncio.run(run_test())
    assert calls == {"pwls": 0, "janitor": 0, "stop": 0}
