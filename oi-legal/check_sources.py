import hashlib
import json
import sqlite3
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB = ROOT / "database" / "legal.sqlite"
CATALOG = ROOT / "catalog" / "verified_sources.json"

def check_source(official_id, source):
    url = source["url"]
    expected = source["sha256"]

    if not url.startswith("https://publications.europa.eu/"):
        raise ValueError("Sursa HTTPS nepermisa")

    request = urllib.request.Request(
        url, headers={"User-Agent": "Neobyte-OI-Legal/0.6"}
    )

    with urllib.request.urlopen(request, timeout=90) as response:
        if response.status != 200:
            raise ValueError("HTTP invalid")
        if not response.url.startswith("https://publications.europa.eu/"):
            raise ValueError("Redirectionare nesigura")
        if "application/xhtml+xml" not in response.headers.get("Content-Type", ""):
            raise ValueError("Format invalid")

        digest = hashlib.sha256()
        size = 0

        while chunk := response.read(65536):
            size += len(chunk)
            if size > 20000000:
                raise ValueError("Fisier prea mare")
            digest.update(chunk)

    actual = digest.hexdigest()
    result = "MATCH" if actual == expected else "CHANGED"

    print(official_id, result)
    print("SHA-256:", actual)

    return result, actual

def save_check(official_id, source, result, sha256=None, details=None):
    checked_at = datetime.now(timezone.utc).isoformat()

    with sqlite3.connect(DB) as conn:
        conn.execute("""
            INSERT INTO source_checks
            (jurisdiction, official_id, source_url,
             checked_at, http_status, sha256, result, details)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            source["jurisdiction"],
            official_id,
            source["url"],
            checked_at,
            200 if result in ("MATCH", "CHANGED") else None,
            sha256,
            result,
            details
        ))

    print("VERIFICARE SALVATA:", official_id, result)

def main():
    sources = json.loads(CATALOG.read_text(encoding="utf-8"))

    for official_id, source in sources.items():
        try:
            result, sha256 = check_source(official_id, source)
            save_check(official_id, source, result, sha256)
        except Exception as error:
            print("EROARE:", official_id, str(error))
            save_check(official_id, source, "ERROR", details=str(error))


if __name__ == "__main__":
    main()
