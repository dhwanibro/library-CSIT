#!/usr/bin/env python3
"""Library data maintenance (PostgreSQL).

  uv run python backend/sync/maintenance.py stats
  uv run python backend/sync/maintenance.py delete-range --from 2025-01-01 --to 2025-01-31 [--yes]
  uv run python backend/sync/maintenance.py keep-last-days 365 [--yes]
  uv run python backend/sync/maintenance.py vacuum

Deletes remove sessions, entry logs and exit logs in the range. Without --yes you are shown
the counts and asked to type DELETE.
"""
import argparse
import sys
from datetime import date, datetime, timedelta

from sqlalchemy import text

from db import MissingConfig, pg_engine

TABLES = ("library_sessions", "library_entry_logs", "library_exit_logs", "library_master")
RANGE_SQL = {
    "library_sessions": "CAST(entry_time AS date) BETWEEN :start AND :end",
    "library_entry_logs": "CAST(log_date AS date) BETWEEN :start AND :end",
    "library_exit_logs": "CAST(log_date AS date) BETWEEN :start AND :end",
}


def stats(pg):
    with pg.connect() as c:
        for t in TABLES:
            n = c.execute(text(f"SELECT COUNT(*) FROM {t}")).scalar_one()
            print(f"{t:22} {n:>10,}")
        row = c.execute(text("SELECT MIN(entry_time), MAX(entry_time) FROM library_sessions")).one()
        print(f"sessions from {row[0]} to {row[1]}")


def counts_in_range(pg, start, end):
    with pg.connect() as c:
        return {t: c.execute(text(f"SELECT COUNT(*) FROM {t} WHERE {w}"), {"start": start, "end": end}).scalar_one()
                for t, w in RANGE_SQL.items()}


def delete_range(pg, start, end, yes=False):
    counts = counts_in_range(pg, start, end)
    for t, n in counts.items():
        print(f"{t:22} {n:>10,} rows from {start} to {end}")
    if not any(counts.values()):
        print("Nothing to delete.")
        return 0
    if not yes and input("Type DELETE to confirm: ").strip() != "DELETE":
        print("Cancelled.")
        return 1
    with pg.begin() as c:
        # sessions first: they reference the log rows
        for t in ("library_sessions", "library_entry_logs", "library_exit_logs"):
            c.execute(text(f"DELETE FROM {t} WHERE {RANGE_SQL[t]}"), {"start": start, "end": end})
    print("Deleted.")
    return 0


def vacuum(pg):
    with pg.connect().execution_options(isolation_level="AUTOCOMMIT") as c:
        for t in TABLES:
            c.execute(text(f"VACUUM ANALYZE {t}"))
            print(f"vacuumed {t}")


def _date(s):
    return datetime.strptime(s, "%Y-%m-%d").date()


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("stats")
    d = sub.add_parser("delete-range")
    d.add_argument("--from", dest="start", type=_date, required=True)
    d.add_argument("--to", dest="end", type=_date, required=True)
    d.add_argument("--yes", action="store_true")
    k = sub.add_parser("keep-last-days")
    k.add_argument("days", type=int)
    k.add_argument("--yes", action="store_true")
    sub.add_parser("vacuum")
    args = p.parse_args(argv)

    try:
        pg = pg_engine()
    except MissingConfig as e:
        print(f"❌ {e}", file=sys.stderr)
        return 2

    if args.cmd == "stats":
        stats(pg)
        return 0
    if args.cmd == "delete-range":
        if args.end < args.start:
            p.error("--to must be on or after --from")
        return delete_range(pg, args.start, args.end, args.yes)
    if args.cmd == "keep-last-days":
        if args.days < 1:
            p.error("days must be at least 1")
        cutoff = date.today() - timedelta(days=args.days)
        return delete_range(pg, date(2000, 1, 1), cutoff, args.yes)
    vacuum(pg)
    return 0


if __name__ == "__main__":
    sys.exit(main())
