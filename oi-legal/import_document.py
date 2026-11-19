import json
import sqlite3
import sys
from pathlib import Path
from datetime import datetime, timezone
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
DB = ROOT / "database" / "legal.sqlite"

OFFICIAL_HOSTS = {
    "FR": {"legifrance.gouv.fr", "www.legifrance.gouv.fr"},
    "EU": {"eur-lex.europa.eu", "publications.europa.eu"},
}

def import_document(file_path):
    data = json.loads(Path(file_path).read_text(encoding="utf-8"))

    required = (
        "jurisdiction", "official_id", "title",
        "source_url", "version_date", "content"
    )

    for field in required:
        if not isinstance(data.get(field), str) or not data[field].strip():
            raise ValueError(f"Câmp lipsă sau invalid: {field}")

    jurisdiction = data["jurisdiction"]
    if jurisdiction not in OFFICIAL_HOSTS:
        raise ValueError("Jurisdicție necunoscută")

    url = urlparse(data["source_url"])
    if url.scheme != "https" or url.hostname not in OFFICIAL_HOSTS[jurisdiction]:
        raise ValueError("Sursa nu aparține domeniului oficial configurat")

    for field in ("version_date", "valid_from", "valid_to"):
        if data.get(field):
            datetime.date(datetime.strptime(data[field], "%Y-%m-%d"))

    with sqlite3.connect(DB) as conn:
        conn.execute("PRAGMA foreign_keys = ON")

        conn.execute("""
            INSERT OR IGNORE INTO documents
            (jurisdiction, official_id, title, source_url)
            VALUES (?, ?, ?, ?)
        """, (
            jurisdiction, data["official_id"],
            data["title"], data["source_url"]
        ))

        doc_id = conn.execute("""
            SELECT id FROM documents
            WHERE jurisdiction = ? AND official_id = ?
        """, (jurisdiction, data["official_id"])).fetchone()[0]

        conn.execute("""
            INSERT OR IGNORE INTO document_versions
            (document_id, version_date, valid_from, valid_to,
             content, retrieved_at)
            VALUES (?, ?, ?, ?, ?, ?)
        """, (
            doc_id,
            data["version_date"],
            data.get("valid_from"),
            data.get("valid_to"),
            data["content"],
            datetime.now(timezone.utc).isoformat()
        ))

    print("Document importat în O.I. Legal:", data["official_id"])
    print("Atenție: autenticitatea și actualitatea nu au fost verificate online.")

if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Utilizare: python3 import_document.py document.json")
    import_document(sys.argv[1])
