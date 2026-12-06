#!/usr/bin/env python3
"""Copy a past date range of gate logs from eSSL into PostgreSQL, then rebuild sessions.

  uv run python backend/sync/historical_backfill.py --from 2026-08-01 --to 2026-08-31 [--yes]

Safe to re-run: logs already copied are skipped (unique on employee + time).
"""
import argparse
import sys
from datetime import datetime

from sqlalchemy import text

from db import MissingConfig, mssql_engine, pg_engine
from library_sync import fetch_logs, insert_logs, run_session_cycle


def _date(s):
    return datetime.strptime(s, "%Y-%m-%d")


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--from", dest="start", type=_date, required=True, help="first day, YYYY-MM-DD")
    p.add_argument("--to", dest="end", type=_date, required=True, help="last day, YYYY-MM-DD")
    p.add_argument("--yes", action="store_true", help="don't ask for confirmation")
    args = p.parse_args(argv)
    if args.end < args.start:
        p.error("--to must be on or after --from")
    end = args.end.replace(hour=23, minute=59, second=59)

    try:
        src, pg = mssql_engine(), pg_engine()
    except MissingConfig as e:
        print(f"❌ {e}", file=sys.stderr)
        return 2

    print(f"Transfer range: {args.start.date()} to {end.date()} ({(end - args.start).days + 1} days)")
    if not args.yes and input("Proceed? (yes/no): ").strip().lower() not in ("y", "yes"):
        print("Cancelled.")
        return 1

    entries = fetch_logs(src, "LibraryINData", start=args.start, end=end)
    exits = fetch_logs(src, "LibraryOUTData", start=args.start, end=end)
    e_new = insert_logs(pg, entries, "library_entry_logs")
    x_new = insert_logs(pg, exits, "library_exit_logs")
    print(f"📥 entries: {e_new} new of {len(entries)}   📤 exits: {x_new} new of {len(exits)}")
    run_session_cycle(pg)

    with pg.connect() as c:
        row = c.execute(text("""
            SELECT COUNT(*) AS total,
                   COUNT(*) FILTER (WHERE session_status = 'active') AS active,
                   COUNT(*) FILTER (WHERE session_status = 'completed') AS completed,
                   COUNT(*) FILTER (WHERE session_status = 'anomaly') AS anomaly,
                   COUNT(DISTINCT employee_code) AS people
              FROM library_sessions""")).one()
    print(f"Sessions in database: {row.total} (active {row.active}, completed {row.completed}, "
          f"anomaly {row.anomaly}); {row.people} people")
    return 0


if __name__ == "__main__":
    sys.exit(main())
