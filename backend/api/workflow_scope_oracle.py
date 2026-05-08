from fastapi import APIRouter, Depends, HTTPException, Body
from pydantic import BaseModel
from typing import Literal, Dict, Any
from database.connection import get_db
from services.scope_oracle import build_universe

router = APIRouter(prefix="/workflow/scope", tags=["workflow"])

class RequirementBody(BaseModel):
    axis: Literal["measurement", "mnemonic"]
    value: str

class OracleRequestBody(BaseModel):
    project_id: str
    requirement: RequirementBody

@router.post("/oracle")
async def scope_oracle(body: OracleRequestBody):
    if not body.requirement.value:
        raise HTTPException(status_code=422, detail="Requirement value cannot be empty")
        
    try:
        conn = get_db.get_connection()
        universe = build_universe(conn, body.project_id, body.requirement.model_dump())
        return universe
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
