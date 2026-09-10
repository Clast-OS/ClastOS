import os
import socket
import getpass
import uuid
import duckdb
from datetime import datetime
from typing import Dict, Any, Optional

def get_current_os_user() -> str:
    """Detect the OS username reliably."""
    try:
        return os.getlogin()
    except Exception:
        return getpass.getuser()

def get_current_machine_name() -> str:
    """Detect the machine name."""
    return socket.gethostname()

def get_or_create_user(conn: duckdb.DuckDBPyConnection) -> Dict[str, Any]:
    """
    Check if a user record exists for the current OS user and machine.
    If not, create one with role='admin'.
    Returns the user record.
    """
    username = get_current_os_user()
    machine_name = get_current_machine_name()
    
    # Check for existing record
    query = "SELECT user_id, username, machine_name, role, created_date, last_active, is_active FROM users WHERE username = ? AND machine_name = ? AND is_active = TRUE"
    result = conn.execute(query, [username, machine_name]).fetchone()
    
    if result:
        # result is a tuple, map to dict
        columns = [desc[0] for desc in conn.description]
        user_record = dict(zip(columns, result))
        
        # Update last_active
        conn.execute("UPDATE users SET last_active = CURRENT_TIMESTAMP WHERE user_id = ?", [user_record['user_id']])
        user_record['last_active'] = datetime.now() # Approximate for return
        
        return user_record
    
    # Create new user
    user_id = str(uuid.uuid4())
    role = 'admin' # Default for Phase 1
    
    conn.execute("""
        INSERT INTO users (user_id, username, machine_name, role, is_active)
        VALUES (?, ?, ?, ?, TRUE)
    """, [user_id, username, machine_name, role])
    
    # Return the new user
    return {
        "user_id": user_id,
        "username": username,
        "machine_name": machine_name,
        "role": role,
        "is_active": True,
        "created_date": datetime.now(),
        "last_active": datetime.now()
    }
