from pydantic import BaseModel


class ProjectCreateRequest(BaseModel):
    name: str
    location: str
    coordinate_system: str
    unit_system: str
    user_id: str


class ProjectSettingsUpdateRequest(BaseModel):
    project_id: str
    user_id: str
    coordinate_system: str


class ProjectOpenRequest(BaseModel):
    project_path: str
    force_open: bool = False
