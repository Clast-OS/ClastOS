from pydantic import BaseModel, Field


class ScopeResolveRequest(BaseModel):
    query: dict = Field(default_factory=dict)
