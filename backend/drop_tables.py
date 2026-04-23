import sqlite3
import os

db_path = 'tat_engine.db'

if not os.path.exists(db_path):
    print(f"Error: {db_path} not found.")
    exit(1)

try:
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    print("Dropping operational tables for schema refresh...")
    cursor.execute("DROP TABLE IF EXISTS orders")
    cursor.execute("DROP TABLE IF EXISTS upload_logs")
    cursor.execute("DROP TABLE IF EXISTS warehouse_risk_flags")
    # We keep 'users' to avoid lockouts
    
    conn.commit()
    conn.close()
    print("Tables dropped successfully.")
except Exception as e:
    print(f"Error: {e}")
    exit(1)
