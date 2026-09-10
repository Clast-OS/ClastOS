from fastapi import APIRouter, HTTPException, Query

from services.user_nodes import (
    UserNodeContract, UserNodePersistInput, UserNodeRunInput, UserNodeScopedPersistInput,
    UserNodeScopedRunInput, get_user_node, list_user_nodes, read_sources, run_user_node,
    run_user_node_and_persist, run_user_node_with_scope,
    run_user_node_with_scope_and_persist, save_project_contract, warm_user_node,
)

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

@router.get("/{node_id}/source")
def get_node_source(node_id: str):
    node = get_user_node(node_id)
    if node is None:
        raise HTTPException(status_code=404, detail="User node not found")
    try:
        return read_sources(node)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/project-contracts")
def post_project_contract(req: UserNodeContract):
    try:
        return save_project_contract(req)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/{node_id}/run")
def run_node(node_id: str, req: UserNodeRunInput):
    try:
        return run_user_node(node_id, req)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/{node_id}/warm")
def warm_node(node_id: str):
    try:
        return warm_user_node(node_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/{node_id}/run-scoped")
def run_scoped_node(node_id: str, req: UserNodeScopedRunInput):
    try:
        return run_user_node_with_scope(node_id, req)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/{node_id}/run-scoped-and-persist")
def run_scoped_and_persist_node(node_id: str, req: UserNodeScopedPersistInput):
    try:
        return run_user_node_with_scope_and_persist(node_id, req)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/{node_id}/run-and-persist")
def run_and_persist_node(node_id: str, req: UserNodePersistInput):
    try:
        return run_user_node_and_persist(node_id, req)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
