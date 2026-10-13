from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field

from agent.context_models import UIStateSnapshot


class AgentProfileBody(BaseModel):
    name: str
    provider_kind: str
    auth_mode: Literal["api_key", "oauth"] = "api_key"
    base_url: str = ""
    model: str = ""
    headers: Dict[str, str] = Field(default_factory=dict)
    stability: Literal["GA", "Beta", "Experimental"] = "Experimental"
    capabilities: List[str] = Field(default_factory=list)
    is_default: bool = False
    api_key: Optional[str] = None
    auto_start: bool = False
    local_server_binary: str = ""
    local_gguf_path: str = ""
    local_extra_args: str = ""
    local_mmproj_path: str = ""
    local_ctx_size: Optional[int] = None
    local_ngl: Optional[int] = None
    embedding_base_url: str = ""
    embedding_model: str = ""


class AgentProfilePatch(BaseModel):
    name: Optional[str] = None
    provider_kind: Optional[str] = None
    auth_mode: Optional[Literal["api_key", "oauth"]] = None
    base_url: Optional[str] = None
    model: Optional[str] = None
    headers: Optional[Dict[str, str]] = None
    stability: Optional[Literal["GA", "Beta", "Experimental"]] = None
    capabilities: Optional[List[str]] = None
    is_default: Optional[bool] = None
    api_key: Optional[str] = None
    auto_start: Optional[bool] = None
    local_server_binary: Optional[str] = None
    local_gguf_path: Optional[str] = None
    local_extra_args: Optional[str] = None
    local_mmproj_path: Optional[str] = None
    local_ctx_size: Optional[int] = None
    local_ngl: Optional[int] = None
    embedding_base_url: Optional[str] = None
    embedding_model: Optional[str] = None


class AgentConnectBody(BaseModel):
    api_key: Optional[str] = None


class AgentModelsBody(BaseModel):
    profile_id: str
    api_key: Optional[str] = None


class AgentChatBody(BaseModel):
    profile_id: str
    message: str
    thread_id: Optional[str] = None
    api_key: Optional[str] = None  # injected by renderer from secure storage
    ui_snapshot: Optional[UIStateSnapshot] = None


class AgentChatResponse(BaseModel):
    thread_id: str
    status: str


class AgentOauthBody(BaseModel):
    payload: Dict[str, Any] = Field(default_factory=dict)
