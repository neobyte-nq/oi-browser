import json
import urllib.request
import urllib.error
from pathlib import Path
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parent
CATALOG = ROOT / "catalog" / "minimal.json"

def check_sources(json_mode=False):
    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    results = []

    print("O.I. Legal — verificare surse oficiale")
    print("Data UTC:", datetime.now(timezone.utc).isoformat())

    for doc in data["documents"]:
        url = doc["source_url"]
        print("\n", doc["jurisdiction"], doc["official_id"])

        try:
            req = urllib.request.Request(
                url,
                headers={"User-Agent": "Neobyte-OI-Legal/0.5"}
            )
            with urllib.request.urlopen(req, timeout=15) as response:
                print("HTTP:", response.status)
                results.append({"jurisdiction": doc["jurisdiction"], "official_id": doc["official_id"], "http_status": response.status, "source_accessible": response.status == 200, "legal_currency_verified": False})
                results.append({"jurisdiction": doc["jurisdiction"], "official_id": doc["official_id"], "http_status": response.status, "source_accessible": response.status == 200, "legal_currency_verified": False})
                print("URL final:", response.url)
                print("Tip:", response.headers.get("Content-Type"))
        except urllib.error.HTTPError as e:
            print("HTTP:", e.code)
            results.append({"jurisdiction": doc["jurisdiction"], "official_id": doc["official_id"], "http_status": e.code, "source_accessible": False, "legal_currency_verified": False})
        except Exception as e:
            print("Eroare:", str(e))

    print("\nVerificare terminată.")
    print("Nu au fost importate documente.")

if __name__ == "__main__":
    check_sources()
