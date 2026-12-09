"""Create a timestamped SQLite backup using SQLite's online backup API."""
from pathlib import Path
from datetime import datetime
import sqlite3

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "db.sqlite3"
BACKUP_DIR = ROOT / "backups"

if not SOURCE.exists():
    raise SystemExit("db.sqlite3 not found")
BACKUP_DIR.mkdir(exist_ok=True)
target = BACKUP_DIR / f"hamzeh-{datetime.now():%Y%m%d-%H%M%S}.sqlite3"
with sqlite3.connect(SOURCE) as src, sqlite3.connect(target) as dst:
    src.backup(dst)
print(f"Backup created: {target}")
