
import duckdb
from backend.database.schema import init_schema

def check_schema():
    conn = duckdb.connect(':memory:')
    init_schema(conn)
    
    print("--- wells ---")
    print(conn.execute("DESCRIBE wells").fetchall())
    
    print("--- datasets ---")
    print(conn.execute("DESCRIBE datasets").fetchall())
    
    print("--- curves ---")
    print(conn.execute("DESCRIBE curves").fetchall())
    
    print("--- zone_slots ---")
    print(conn.execute("DESCRIBE zone_slots").fetchall())
    
    print("--- zone_datasets ---")
    print(conn.execute("DESCRIBE zone_datasets").fetchall())

if __name__ == "__main__":
    check_schema()
