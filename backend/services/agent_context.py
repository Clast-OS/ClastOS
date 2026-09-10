from __future__ import annotations

from agent.context_models import UIStateSnapshot


class AgentContextService:
    def __init__(self) -> None:
        self._snapshot: UIStateSnapshot | None = None

    def get(self) -> UIStateSnapshot | None:
        return self._snapshot

    def put(self, snapshot: UIStateSnapshot) -> UIStateSnapshot:
        self._snapshot = snapshot
        return snapshot

    def get_for_project(self, project_id: str | None) -> UIStateSnapshot | None:
        if not self._snapshot:
            return None
        snapshot_project_id = self._snapshot.project_context.project_id
        if project_id and snapshot_project_id and snapshot_project_id != project_id:
            return None
        return self._snapshot

    def reset(self, project_id: str | None = None) -> None:
        if not self._snapshot:
            return
        if project_id and self._snapshot.project_context.project_id not in (None, project_id):
            return
        self._snapshot = None


agent_context_service = AgentContextService()
