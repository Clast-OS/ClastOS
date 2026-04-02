"""Project initialization and settings."""
import os
import uuid
import json
from datetime import datetime
from typing import Dict, Any
from .connection import get_db
from .connection_project import set_active_project
from .schema import init_schema
from .auth_service import get_current_os_user, get_current_machine_name


def initialize_project_folder(project_path: str, project_name: str, coordinate_system: str, unit_system: str, user_id: str) -> str:
    """Initialize a new project folder, subfolders, and database."""
    if not os.path.exists(project_path):
        os.makedirs(project_path)
    for folder in ['vault', 'metadata', 'audit', 'exports', 'reports', 'plugins']:
        os.makedirs(os.path.join(project_path, folder), exist_ok=True)

    db_path = os.path.join(project_path, 'project.duckdb')
    get_db.initialize(db_path)
    conn = get_db.get_connection()
    username = get_current_os_user()
    machine_name = get_current_machine_name()
    conn.execute("INSERT INTO users (user_id, username, machine_name, role, is_active, created_date, last_active) VALUES (?, ?, ?, 'admin', TRUE, ?, ?)", [user_id, username, machine_name, datetime.now(), datetime.now()])
    project_id = str(uuid.uuid4())
    conn.execute("INSERT INTO projects (project_id, project_name, created_date, last_modified, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES (?, ?, ?, ?, ?, 'KB', ?, ?, '0.1.0')", [project_id, project_name, datetime.now(), datetime.now(), coordinate_system, unit_system, user_id])
    set_active_project(project_id, project_path, project_name)
    lock_path = os.path.join(project_path, 'project.lock')
    with open(lock_path, 'w') as f:
        json.dump({"user_id": user_id, "username": username, "machine_name": machine_name, "opened_at": datetime.now().isoformat(), "last_heartbeat": datetime.now().isoformat()}, f)
    return project_id


def update_project_settings(project_id: str, user_id: str, coordinate_system: str) -> bool:
    """Update project settings and record audit log."""
    conn = get_db.get_connection()
    project = conn.execute("SELECT coordinate_system, project_name FROM projects WHERE project_id = ?", [project_id]).fetchone()
    if not project:
        return False
    old_system, project_name = project
    if old_system == coordinate_system:
        return True
    conn.execute("UPDATE projects SET coordinate_system = ?, last_modified = ? WHERE project_id = ?", [coordinate_system, datetime.now(), project_id])
    from .audit import log_action
    log_action(conn, user_id=user_id, username=get_current_os_user(), action_type="edit", object_type="project", object_id=project_id, object_name=project_name, description=f"Changed coordinate system from {old_system} to {coordinate_system}", before_value={"coordinate_system": old_system}, after_value={"coordinate_system": coordinate_system})
    return True
