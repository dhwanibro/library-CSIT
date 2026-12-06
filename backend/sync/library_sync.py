#!/usr/bin/env python3
"""eSSL → PostgreSQL library sync.

  uv run python backend/sync/library_sync.py          # run forever (PM2: library-sync)
  uv run python backend/sync/library_sync.py --once   # one cycle, then exit

Data flow:
  StudentEmpStaffLibraryMaster → library_master      (every 5 min)
  LibraryINData / LibraryOUTData → entry / exit logs  (every 10 s, last 24 h)
  entry + exit logs → library_sessions                (SQL: compute_library_sessions())
  forgotten check-outs → 'anomaly' at 02:00           (SQL: auto_close_library_sessions())
"""
import argparse
import json
import signal
import sys
import time
import traceback
from datetime import datetime

from sqlalchemy import text

from db import MissingConfig, mssql_engine, pg_engine

MASTER_SYNC_INTERVAL = 300
LOG_SYNC_INTERVAL = 10
SESSION_COMPUTE_INTERVAL = 10
BATCH_SIZE = 2000

running = True


def _ts():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def _blank_to_none(v):
    if v is None or (isinstance(v, str) and not v.strip()):
        return None
    return v


# ---------------------------------------------------------------- master

MASTER_COLUMNS = [
    "employee_id", "student_no", "employee_name", "employee_code", "batch", "gender", "designation",
    "status", "company_name", "dob", "email", "employee_photo", "rc_name", "home_town", "housing_block",
    "father_name", "father_email", "father_mobile", "mother_name", "mother_email", "mother_mobile", "blood_group",
]
OPTIONAL = {c for c in MASTER_COLUMNS} - {"employee_id", "employee_name", "employee_code", "batch", "gender", "status", "company_name"}

UPSERT_MASTER = text(
    f"""INSERT INTO library_master ({', '.join(MASTER_COLUMNS)})
        VALUES ({', '.join(':' + c for c in MASTER_COLUMNS)})
        ON CONFLICT (employee_id) DO UPDATE SET
        {', '.join(f'{c} = EXCLUDED.{c}' for c in MASTER_COLUMNS if c != 'employee_id')}"""
)


def master_rows_to_params(rows):
    out = []
    for r in rows:
        d = dict(zip(MASTER_COLUMNS, r))
        for c in OPTIONAL:
            d[c] = _blank_to_none(d[c])
        out.append(d)
    return out


def upsert_master(pg, params):
    with pg.begin() as conn:
        for i in range(0, len(params), BATCH_SIZE):
            conn.execute(UPSERT_MASTER, params[i : i + BATCH_SIZE])
    return len(params)


def sync_library_master(src, pg):
    t0 = time.time()
    with src.connect() as c:
        rows = c.execute(text("""
            SELECT EmployeeId, [Student No.], EmployeeName, EmployeeCode, Batch, Gender, Designation,
                   Status, CompanyFName, DOB, Email, EmployeePhoto, [RC Name], [Home Town], [Housing Block],
                   FatherName, [Father Email ID], [Father Mobile No.], MotherName, [Mother Email ID],
                   [Mother Mobile No.], BLOODGROUP
              FROM StudentEmpStaffLibraryMaster""")).fetchall()
    if not rows:
        print(f"[{_ts()}] Master: 0 rows from source — skipped")
        return 0
    n = upsert_master(pg, master_rows_to_params(rows))
    update_metadata(pg, master_count=n)
    print(f"[{_ts()}] ✅ Master: upserted {n} records in {time.time() - t0:.2f}s")
    return n


# ---------------------------------------------------------------- logs

def insert_logs(pg, rows, table):
    """rows: (department, code, name, device_id, device_name, log_date). Duplicates are ignored."""
    if table not in ("library_entry_logs", "library_exit_logs"):
        raise ValueError(table)
    if not rows:
        return 0
    # One statement per batch; RETURNING counts only rows that were really new
    sql = text(f"""
        INSERT INTO {table} (department_name, employee_code, person_name, device_id, device_name, log_date)
        SELECT r.dept, r.code, r.name, r.dev_id, r.dev_name, r.log_date
          FROM jsonb_to_recordset(CAST(:rows AS jsonb))
               AS r(dept text, code text, name text, dev_id int, dev_name text, log_date timestamp)
        ON CONFLICT (employee_code, log_date) DO NOTHING
        RETURNING 1""")
    params = [
        {"dept": r[0], "code": r[1], "name": r[2], "dev_id": int(r[3]), "dev_name": r[4],
         "log_date": r[5].isoformat(sep=" ") if hasattr(r[5], "isoformat") else str(r[5])}
        for r in rows
    ]
    inserted = 0
    with pg.begin() as conn:
        for i in range(0, len(params), BATCH_SIZE):
            inserted += len(conn.execute(sql, {"rows": json.dumps(params[i : i + BATCH_SIZE])}).fetchall())
    return inserted


def fetch_logs(src, view, since_sql="DATEADD(HOUR, -24, GETDATE())", start=None, end=None):
    if view not in ("LibraryINData", "LibraryOUTData"):
        raise ValueError(view)
    where = "LogDate >= :start AND LogDate <= :end" if start else f"LogDate >= {since_sql}"
    with src.connect() as c:
        return c.execute(
            text(f"""SELECT DepartmentFName, Code, Name, DeviceId, DeviceFName, LogDate
                       FROM {view} WHERE {where} ORDER BY LogDate"""),
            {"start": start, "end": end} if start else {},
        ).fetchall()


def sync_library_logs(src, pg):
    t0 = time.time()
    entries = fetch_logs(src, "LibraryINData")
    exits = fetch_logs(src, "LibraryOUTData")
    e_new = insert_logs(pg, entries, "library_entry_logs")
    x_new = insert_logs(pg, exits, "library_exit_logs")
    update_metadata(pg, entry_count=e_new, exit_count=x_new)
    print(f"[{_ts()}] ✅ Logs: {e_new} new entries, {x_new} new exits "
          f"(fetched {len(entries)}+{len(exits)}) in {time.time() - t0:.2f}s")
    return e_new, x_new


# ---------------------------------------------------------------- sessions

def run_session_cycle(pg):
    """Build sessions from logs and close forgotten check-outs. Returns (new, updated, reentry, closed)."""
    with pg.begin() as conn:
        new, updated, reentry = conn.execute(text("SELECT * FROM compute_library_sessions()")).one()
        closed = conn.execute(text("SELECT auto_close_library_sessions()")).scalar_one()
    parts = [f"{n} {label}" for n, label in ((new, "new"), (updated, "updated"), (reentry, "reentry-closed"), (closed, "auto-closed")) if n]
    print(f"[{_ts()}] ✅ Sessions: {', '.join(parts) or 'no changes'}")
    return new, updated, reentry, closed


def update_metadata(pg, master_count=None, entry_count=None, exit_count=None):
    sets, params = [], {}
    if master_count is not None:
        sets += ["last_master_sync = LOCALTIMESTAMP", "master_record_count = :mc"]
        params["mc"] = master_count
    if entry_count is not None:
        sets += ["last_entry_sync = LOCALTIMESTAMP", "entry_record_count = :ec"]
        params["ec"] = entry_count
    if exit_count is not None:
        sets += ["last_exit_sync = LOCALTIMESTAMP", "exit_record_count = :xc"]
        params["xc"] = exit_count
    if not sets:
        return
    with pg.begin() as conn:
        conn.execute(text("INSERT INTO sync_metadata (id) VALUES (1) ON CONFLICT DO NOTHING"))
        conn.execute(text(f"UPDATE sync_metadata SET {', '.join(sets)} WHERE id = 1"), params)


# ---------------------------------------------------------------- main loop

def _stop(signum, _frame):
    global running
    running = False
    print(f"\n[{_ts()}] Signal {signum} received — stopping after the current step…")


def _safe(name, fn, *args):
    try:
        return fn(*args)
    except Exception as e:  # keep the loop alive; the next tick retries
        print(f"[{_ts()}] ❌ {name} failed: {e}")
        traceback.print_exc()
        return None


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--once", action="store_true", help="run one full cycle and exit")
    args = parser.parse_args(argv)

    try:
        src = mssql_engine()
        pg = pg_engine()
    except MissingConfig as e:
        print(f"❌ {e}", file=sys.stderr)
        return 2

    signal.signal(signal.SIGINT, _stop)
    signal.signal(signal.SIGTERM, _stop)

    steps = [
        ("master_sync", MASTER_SYNC_INTERVAL, lambda: sync_library_master(src, pg)),
        ("log_sync", LOG_SYNC_INTERVAL, lambda: sync_library_logs(src, pg)),
        ("sessions", SESSION_COMPUTE_INTERVAL, lambda: run_session_cycle(pg)),
    ]
    for name, _, fn in steps:
        _safe(name, fn)
    if args.once:
        return 0

    last = {name: time.time() for name, _, _ in steps}
    try:
        while running:
            now = time.time()
            for name, interval, fn in steps:
                if now - last[name] >= interval:
                    last[name] = now
                    _safe(name, fn)
            time.sleep(0.5)
    finally:
        src.dispose()
        pg.dispose()
        print(f"[{_ts()}] ✅ Shutdown complete.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
