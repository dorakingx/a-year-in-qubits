"""Run the Snowflake SQL locally and compare it with docs/data/analytics.json.

Each statement is parsed as Snowflake SQL by sqlglot, translated to DuckDB and
run in memory. This checks the logic. It is not a run on Snowflake.

    pip install -r requirements-dev.txt
    python tools/check_sql.py
"""
import json
from pathlib import Path

import duckdb
import sqlglot
from sqlglot import exp

ROOT = Path(__file__).resolve().parent.parent
db = duckdb.connect()


def run(name):
    """Return the rows of every SELECT in one file."""
    results = []
    for tree in sqlglot.parse((ROOT / "snowflake" / name).read_text(), read="snowflake"):
        if tree is None or isinstance(tree, exp.Use):
            continue
        if isinstance(tree, exp.Create) and tree.kind == "DATABASE":
            continue  # DuckDB has no CREATE DATABASE; the default database is used
        if isinstance(tree, exp.Create) and tree.kind == "SCHEMA":
            db.execute("CREATE SCHEMA ARCHIVE; USE ARCHIVE;")
            continue
        cursor = db.execute(tree.sql(dialect="duckdb"))
        if isinstance(tree, exp.Query):
            results.append(cursor.fetchall())
    return results


expected = json.loads((ROOT / "docs/data/analytics.json").read_text())
run("01_load.sql")
(monthly,) = run("02_monthly_activity.sql")
gaps, evidence, missing = run("03_evidence_gaps.sql")

checks = {
    "monthly activity": {(str(m)[:7], t): n for m, t, n in monthly}
    == {(m["month"], t): n for m in expected["months"] for t, n in m["by_topic"].items()},
    "days between notes": sorted((str(a), str(b), d) for a, b, d in gaps)
    == sorted((g["from"], g["to"], g["days"]) for g in expected["gaps"]),
    "longest gap": gaps[0][2] == expected["longest_gap"]["days"],
    "sources by type": evidence == [(e["evidence"], e["count"]) for e in expected["evidence"]],
    "notes without a number": [r[0] for r in missing] == expected["quantified"]["missing"],
}
csv_rows = db.execute(
    "SELECT * FROM read_csv(?, header=true, all_varchar=true) ORDER BY ID", [str(ROOT / "snowflake/entries.csv")]
).fetchall()
table = db.execute("SELECT CAST(COLUMNS(*) AS VARCHAR) FROM ENTRIES ORDER BY ID").fetchall()
checks["CSV matches the table"] = csv_rows == table

for name, ok in checks.items():
    print("pass" if ok else "FAIL", name)
raise SystemExit(0 if all(checks.values()) else 1)
