import sqlite3
import os

db_path = 'tat_engine.db'

if os.path.exists(db_path):
    print(f"Backing up {db_path}...")
    os.rename(db_path, db_path + '.bak')

print("Creating fresh database with updated schema...")

# We'll use the Python models to recreate the tables
from models.database import create_tables, SessionLocal, Order
from datetime import datetime

try:
    create_tables()
    print("Database schema updated successfully.")
    
    # Verify tables
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    cursor.execute("SELECT name FROM sqlite_master WHERE type='table';")
    tables = cursor.fetchall()
    print(f"Tables created: {[t[0] for t in tables]}")
    
    # Check columns of 'orders'
    cursor.execute("PRAGMA table_info(orders);")
    columns = cursor.fetchall()
    print("\n'orders' table columns:")
    for col in columns:
        print(f" - {col[1]} ({col[2]})")
        
    conn.close()
except Exception as e:
    print(f"Error: {e}")
    if os.path.exists(db_path + '.bak'):
        print("Restoring backup...")
        if os.path.exists(db_path): os.remove(db_path)
        os.rename(db_path + '.bak', db_path)
