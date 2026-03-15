import os
import uuid
import json
import duckdb
from datetime import datetime
from typing import Dict, Any
from .connection import get_db
from .schema import init_schema
from .auth_service import get_current_os_user, get_current_machine_name

def initialize_project_folder(project_path: str, project_name: str, coordinate_system: str, unit_system: str, user_id: str) -> str:
    """
    Initialize a new project folder, subfolders, and database.
    Returns the project_id.
    """
    if not os.path.exists(project_path):
        os.makedirs(project_path)

    subfolders = ['vault', 'metadata', 'audit', 'exports', 'reports', 'plugins']
    for folder in subfolders:
        os.makedirs(os.path.join(project_path, folder), exist_ok=True)

    db_path = os.path.join(project_path, 'project.duckdb')
    
    # Initialize the database connection for this project
    get_db.initialize(db_path)
    conn = get_db.get_connection()
    
    username = get_current_os_user()
    machine_name = get_current_machine_name()
    
    # We MUST insert the user into the local users table first to satisfy FK constraints
    # in the projects table (created_by) and wells table (loaded_by) later.
    conn.execute("""
        INSERT INTO users (user_id, username, machine_name, role, is_active, created_date, last_active)
        VALUES (?, ?, ?, 'admin', TRUE, ?, ?)
    """, [user_id, username, machine_name, datetime.now(), datetime.now()])
    
    project_id = str(uuid.uuid4())
    
    # Insert project record
    conn.execute("""
        INSERT INTO projects (
            project_id, project_name, created_date, last_modified, 
            coordinate_system, depth_reference, unit_system, 
            created_by, software_version
        ) VALUES (?, ?, ?, ?, ?, 'KB', ?, ?, '0.1.0')
    """, [
        project_id, project_name, datetime.now(), datetime.now(),
        coordinate_system, unit_system, user_id
    ])

    # Set active project
    from .connection import set_active_project
    set_active_project(project_id, project_path, project_name)
    
    # Create project.lock
    lock_data = {
        "user_id": user_id,
        "username": username,
        "machine_name": machine_name,
        "opened_at": datetime.now().isoformat(),
        "last_heartbeat": datetime.now().isoformat()
    }
    
    lock_path = os.path.join(project_path, 'project.lock')
    with open(lock_path, 'w') as f:
        json.dump(lock_data, f)
        
    return project_id

def update_project_settings(project_id: str, user_id: str, coordinate_system: str) -> bool:
    """
    Updates project settings and records an audit log entry.
    """
    conn = get_db.get_connection()
    
    # 1. Get before value
    project = conn.execute("SELECT coordinate_system, project_name FROM projects WHERE project_id = ?", [project_id]).fetchone()
    if not project:
        return False
    
    old_system = project[0]
    project_name = project[1]
    
    if old_system == coordinate_system:
        return True # No change needed
        
    # 2. Update projects table
    conn.execute("""
        UPDATE projects 
        SET coordinate_system = ?, last_modified = ?
        WHERE project_id = ?
    """, [coordinate_system, datetime.now(), project_id])
    
    # 3. Write to audit_log
    from .audit import log_action
    username = get_current_os_user()
    
    log_action(
        conn,
        user_id=user_id,
        username=username,
        action_type="edit",
        object_type="project",
        object_id=project_id,
        object_name=project_name,
        description=f"Changed coordinate system from {old_system} to {coordinate_system}",
        before_value={"coordinate_system": old_system},
        after_value={"coordinate_system": coordinate_system}
    )
    
    return True

def get_project_metadata(project_path: str) -> Dict[str, Any]:
    """
    Reads basic metadata from a project's duckdb. 
    Uses existing connection if available to avoid configuration conflicts.
    """
    db_path = os.path.join(project_path, 'project.duckdb')
    if not os.path.exists(db_path):
        raise FileNotFoundError(f"Project database not found at {db_path}")
    
    # Try to use existing connection if it matches the path
    conn = None
    is_temp = False
    try:
        active_conn = get_db.get_connection()
        if hasattr(get_db, '_db_path') and get_db._db_path == db_path:
            conn = active_conn
    except Exception:
        pass

    if conn is None:
        conn = duckdb.connect(db_path)
        is_temp = True

    try:
        project = conn.execute("SELECT project_name, coordinate_system, unit_system, created_date, last_modified FROM projects LIMIT 1").fetchone()
        well_count_row = conn.execute("SELECT COUNT(*) FROM wells WHERE is_active = TRUE").fetchone()
        well_count = well_count_row[0] if well_count_row else 0
        
        if not project:
            # Handle newly created projects that don't have a record yet
            folder_name = os.path.basename(project_path)
            metadata = {
                "name": folder_name,
                "path": project_path,
                "coordinate_system": None,
                "unit_system": None,
                "created_at": None,
                "last_modified": None,
                "well_count": 0,
                "status": "empty"
            }
        else:
            metadata = {
                "name": project[0],
                "path": project_path,
                "coordinate_system": project[1],
                "unit_system": project[2],
                "created_at": project[3].isoformat() if project[3] else None,
                "last_modified": project[4].isoformat() if project[4] else None,
                "well_count": well_count,
                "status": "active"
            }
    finally:
        if is_temp:
            conn.close()
            
    return metadata

def discover_projects(base_path: str) -> list[Dict[str, Any]]:
    """
    Scans base_path for folders containing project.duckdb.
    """
    if not os.path.exists(base_path):
        return []
        
    projects = []
    for item in os.listdir(base_path):
        item_path = os.path.join(base_path, item)
        if os.path.isdir(item_path):
            db_path = os.path.join(item_path, 'project.duckdb')
            if os.path.exists(db_path):
                try:
                    meta = get_project_metadata(item_path)
                    projects.append(meta)
                except Exception as e:
                    print(f"Error reading project at {item_path}: {e}")
                    
    return projects

def open_project(project_path: str) -> Dict[str, Any]:
    """
    Opens a project by initializing the global connection.
    Runs cleanup on open to remove orphaned records from failed loads.
    """
    db_path = os.path.join(project_path, 'project.duckdb')
    if not os.path.exists(db_path):
        raise FileNotFoundError(f"Project database not found at {db_path}")
        
    get_db.initialize(db_path)
    
    # Cleanup orphaned records on every project open
    conn = get_db.get_connection()
    cleanup_empty_datasets(conn)
    
    return get_project_metadata(project_path)

def cleanup_empty_curves(conn: duckdb.DuckDBPyConnection) -> None:
    """Removes curves and curve data that failed to load (point_count = 0)"""
    conn.execute("""
        DELETE FROM curve_data WHERE curve_id IN (
            SELECT curve_id FROM curves WHERE point_count = 0
        )
    """)
    conn.execute("DELETE FROM curves WHERE point_count = 0")

def cleanup_empty_datasets(conn: duckdb.DuckDBPyConnection) -> None:
    """Removes empty curves, then orphaned datasets with no remaining curves."""
    # Step 1: Clean empty curves first
    cleanup_empty_curves(conn)
    # Step 2: Delete datasets that have no curves at all
    conn.execute("""
        DELETE FROM datasets WHERE dataset_id NOT IN (
            SELECT DISTINCT dataset_id FROM curves
        )
    """)
