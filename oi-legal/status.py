import json
import sqlite3
from pathlib import Path

db = Path(__file__).parent / "database" / "legal.sqlite"

result = {
    "module": "O.I. Legal",
    "database_exists": db.is_file(),
    "jurisdictions": [],
    "documents": 0
}

if db.is_file():
    with sqlite3.connect(db) as conn:
        result["documents"] = conn.execute(
            "SELECT COUNT(*) FROM documents"
        ).fetchone()[0]

        rows = conn.execute(
            "SELECT jurisdiction, last_checked, last_success, status "
            "FROM sync_status ORDER BY jurisdiction"
        ).fetchall()

        result["jurisdictions"] = [
            {
                "code": code,
                "last_checked": checked,
                "last_success": success,
                "status": status
            }
            for code, checked, success, status in rows
        ]

print(json.dumps(result, ensure_ascii=False, indent=2))
