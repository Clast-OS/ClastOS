"""Current user and project lookup helpers."""
import duckdb


def get_current_user(conn: duckdb.DuckDBPyConnection) -> tuple:
    """Get the current user from the database."""
    return conn.execute("SELECT user_id, username FROM users LIMIT 1").fetchone()


def get_project_id_and_name(conn: duckdb.DuckDBPyConnection) -> tuple:
    """Get the current project ID and name."""
    return conn.execute("SELECT project_id, project_name FROM projects LIMIT 1").fetchone()
