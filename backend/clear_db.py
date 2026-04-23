import sqlite3
import os

db_path = 'tat_engine.db'

if not os.path.exists(db_path):
    print(f"Error: {db_path} not found.")
    exit(1)

try:
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    print("Clearing operational data...")
    cursor.execute("DELETE FROM orders")
    cursor.execute("DELETE FROM upload_logs")
    cursor.execute("DELETE FROM warehouse_risk_flags")
    
    conn.commit()
    conn.close()
    print("Database cleared successfully.")
except Exception as e:
    print(f"Error: {e}")
    exit(1)
