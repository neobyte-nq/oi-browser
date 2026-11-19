import sqlite3
import sys
from pathlib import Path

DB = Path(__file__).parent / "database" / "legal.sqlite"

def find_document(celex):
    with sqlite3.connect(f"file:{DB}?mode=ro", uri=True) as conn:
        return conn.execute(
            "SELECT id, jurisdiction, official_id, title, source_url "
            "FROM documents WHERE official_id = ?",
            (celex,)
        ).fetchone()

if __name__ == "__main__" and len(sys.argv) == 2:
    if len(sys.argv) != 2:
        sys.exit("Utilizare: python3 query_legal.py CELEX")

    result = find_document(sys.argv[1])

    if result:
        print("DOCUMENT GASIT:", result)
    else:
        print("DOCUMENT NEGASIT")

def find_consolidations(celex):
    with sqlite3.connect(f"file:{DB}?mode=ro", uri=True) as conn:
        return conn.execute(
            "SELECT b.official_id, b.title, b.source_url "
            "FROM document_relations r "
            "JOIN documents a ON a.id = r.source_document_id "
            "JOIN documents b ON b.id = r.target_document_id "
            "WHERE a.official_id = ? "
            "AND r.relation_type = 'has_consolidation' "
            "ORDER BY b.official_id",
            (celex,)
        ).fetchall()

def find_versions(celex):
    with sqlite3.connect(f"file:{DB}?mode=ro", uri=True) as conn:
        return conn.execute(
            "SELECT v.version_date, v.valid_from, v.valid_to, "
            "LENGTH(v.content) "
            "FROM document_versions v "
            "JOIN documents d ON d.id = v.document_id "
            "WHERE d.official_id = ? "
            "ORDER BY v.version_date DESC",
            (celex,)
        ).fetchall()

def legal_summary(celex):
    document = find_document(celex)
    if document is None:
        return {"celex": celex, "found": False}

    return {
        "celex": document[2],
        "found": True,
        "jurisdiction": document[1],
        "title": document[3],
        "source_url": document[4],
        "versions": find_versions(celex),
        "consolidations": find_consolidations(celex),
        "current_status": "NOT_VERIFIED",
        "warning": "Actualitatea juridica nu a fost verificata."
    }

if __name__ == "__main__" and len(sys.argv) == 3 and sys.argv[1] == "--json":
    import json
    print(json.dumps(legal_summary(sys.argv[2]), ensure_ascii=False))
