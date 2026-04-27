from fastapi import APIRouter, HTTPException, Query

from services.user_nodes import UserNodeRunInput, get_user_node, list_user_nodes, run_user_node

router = APIRouter(prefix="/user-nodes", tags=["user-nodes"])


@router.get("")
def get_nodes(
    active_only: bool = Query(default=False),
    agent_visible_only: bool = Query(default=False),
):
    nodes = list_user_nodes()
    if active_only:
        nodes = [node for node in nodes if node.active and node.valid]
    if agent_visible_only:
        nodes = [node for node in nodes if node.agent_visible]
    return {"nodes": nodes}


@router.get("/{node_id}")
def get_node(node_id: str):
    node = get_user_node(node_id)
    if node is None:
        raise HTTPException(status_code=404, detail="User node not found")
    return node


@router.post("/{node_id}/run")
def run_node(node_id: str, req: UserNodeRunInput):
    try:
        return run_user_node(node_id, req)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
