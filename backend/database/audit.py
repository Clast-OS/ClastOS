# audit_log is append-only. Use log_action() exclusively.
# Never call UPDATE or DELETE on audit_log directly.

import uuid
from datetime import datetime
from typing import Optional, Any
import json

def log_action(conn, user_id: str, action_type: str, object_type: str, 
               object_id: str, object_name: str, description: str, 
               username: str = "SYSTEM",
               before_value: Optional[Any] = None, 
               after_value: Optional[Any] = None,
               parameters: Optional[Any] = None,
               workflow_id: Optional[str] = None,
               agent_action: bool = False, 
               agent_confidence: Optional[float] = None):
    """
    Function to write to the audit_log table. 
    This is the ONLY allowed way to write to audit_log.
    """
    log_id = str(uuid.uuid4())
    timestamp = datetime.now()
    
    # Ensure JSON serialization for optional values
    before_json = json.dumps(before_value) if before_value is not None else None
    after_json = json.dumps(after_value) if after_value is not None else None
    params_json = json.dumps(parameters) if parameters is not None else None
    
    conn.execute("""
        INSERT INTO audit_log (
            log_id, timestamp, user_id, username, action_type, 
            object_type, object_id, object_name, description, 
            parameters, before_value, after_value, workflow_id, 
            agent_action, agent_confidence
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, [
        log_id, timestamp, user_id, username, action_type,
        object_type, object_id, object_name, description,
        params_json, before_json, after_json, workflow_id,
        agent_action, agent_confidence
    ])
