#!/usr/bin/env python3
"""
Library Database Sync Script — OPTIMIZED v2
============================================
High-performance synchronization from MSSQL (ESSL) → MySQL (library_db)

Data flow:
  MSSQL views                 →  MySQL tables
  ─────────────────────────────────────────────
  StudentEmpStaffLibraryMaster →  library_master
  LibraryINData               →  library_entry_logs
  LibraryOUTData              →  library_exit_logs
  (computed)                  →  library_sessions

Key improvements over v1:
  • No pandas — direct cursor fetch + batch executemany
  • Master sync only every 5 min (stable data)
  • Session computation only for NEW unprocessed entries
  • Proper re-entry handling (earliest next-entry, not any)
  • Correct exit-before-next-entry constraint
  • Parameterised queries everywhere (no SQL injection)
  • Full error visibility (no bare except)
  • Atomic transactions — no half-written state
  • Graceful shutdown mid-cycle safe
"""

import sqlalchemy
from sqlalchemy import text
from sqlalchemy.pool import QueuePool
import time
from datetime import datetime
import signal
import sys
import traceback
from urllib.parse import quote_plus
from dotenv import load_dotenv
import os

load_dotenv()

# ============================================================================
# Configuration
# ============================================================================

MSSQL_CONFIG = {
    'host':     os.getenv('ESSL_HOST'),
    'port':     int(os.getenv('ESSL_PORT', '1433')),
    'database': os.getenv('ESSL_DATABASE'),
    'user':     os.getenv('ESSL_USER'),
    'password': os.getenv('ESSL_PASSWORD'),
    'driver':   os.getenv('ESSL_DRIVER', 'ODBC Driver 18 for SQL Server'),
}

MYSQL_CONFIG = {
    'host':     os.getenv('DB_HOST'),
    'port':     int(os.getenv('DB_PORT', '3306')),
    'database': os.getenv('DB_NAME'),
    'user':     os.getenv('DB_USER'),
    'password': os.getenv('DB_PASSWORD'),
    'charset':  'utf8mb4',
}

# Tunable intervals (seconds)
MASTER_SYNC_INTERVAL     = 300   # 5 min — master data rarely changes
LOG_SYNC_INTERVAL        = 10    # 10 s  — logs are high velocity
SESSION_COMPUTE_INTERVAL = 10    # 10 s  — reactive to new logs
AUTO_CLOSE_INTERVAL      = 30    # 30 s  — periodic maintenance

BATCH_SIZE = 2000  # rows per INSERT batch

# ============================================================================
# Database Engines (pooled)
# ============================================================================

_mssql_password = quote_plus(MSSQL_CONFIG['password']) if MSSQL_CONFIG['password'] else ''
_mssql_driver   = MSSQL_CONFIG['driver'].replace(' ', '+')
mssql_url = (
    f"mssql+pyodbc://{MSSQL_CONFIG['user']}:{_mssql_password}"
    f"@{MSSQL_CONFIG['host']}:{MSSQL_CONFIG['port']}/{MSSQL_CONFIG['database']}"
    f"?driver={_mssql_driver}&TrustServerCertificate=yes"
)
mssql_engine = sqlalchemy.create_engine(
    mssql_url,
    poolclass=QueuePool,
    pool_size=3,
    max_overflow=5,
    pool_pre_ping=True,
)

_mysql_password = quote_plus(MYSQL_CONFIG['password']) if MYSQL_CONFIG['password'] else ''
mysql_url = (
    f"mysql+mysqlconnector://{MYSQL_CONFIG['user']}:{_mysql_password}"
    f"@{MYSQL_CONFIG['host']}:{MYSQL_CONFIG['port']}/{MYSQL_CONFIG['database']}"
    f"?charset={MYSQL_CONFIG['charset']}"
)
mysql_engine = sqlalchemy.create_engine(
    mysql_url,
    poolclass=QueuePool,
    pool_size=5,
    max_overflow=10,
    pool_pre_ping=True,
)

# ============================================================================
# Graceful shutdown
# ============================================================================

running = True

def _signal_handler(signum, frame):
    global running
    running = False
    print(f"\n[{_ts()}] Signal {signum} received — shutting down after current operation…")

signal.signal(signal.SIGINT, _signal_handler)
signal.signal(signal.SIGTERM, _signal_handler)

# ============================================================================
# Helpers
# ============================================================================

def _ts():
    """Short timestamp for log lines."""
    return datetime.now().strftime('%Y-%m-%d %H:%M:%S')


def _closing_time_expr(entry_col: str) -> str:
    """
    Return a SQL CASE expression that computes the library closing time
    (2 AM boundary) for a given entry-time column name.

    Library hours: opens sometime after 2 AM, closes at 2 AM next day.
    • Entry 02:00–23:59  →  closing = next day 02:00
    • Entry 00:00–01:59  →  closing = same day 02:00
    """
    return (
        f"CASE "
        f"  WHEN HOUR({entry_col}) >= 0 AND HOUR({entry_col}) < 2 "
        f"  THEN DATE({entry_col}) + INTERVAL 2 HOUR "
        f"  ELSE DATE_ADD(DATE({entry_col}), INTERVAL 1 DAY) + INTERVAL 2 HOUR "
        f"END"
    )


# Pre-compute the expressions used in session queries
_CLOSE_E = _closing_time_expr('e.log_date')      # closing time for entry e
_CLOSE_S = _closing_time_expr('s.entry_time')     # closing time for session s
_CLOSE_SI = _closing_time_expr('s_inner.entry_time')  # closing time for s_inner alias


def _next_entry_subquery(emp_col: str, after_col: str, closing_expr: str, excluding_id: str = None) -> str:
    """
    Returns a subquery string that finds the earliest next entry log
    by the same employee after `after_col`, within the library closing window.
    """
    exclude_clause = f"AND e2.id != {excluding_id}" if excluding_id else ""
    return (
        f"(SELECT MIN(e2.log_date) "
        f" FROM library_entry_logs e2 "
        f" WHERE e2.employee_code = {emp_col} "
        f"   AND e2.log_date > {after_col} "
        f"   AND e2.log_date <= {closing_expr} "
        f"   {exclude_clause})"
    )


def _first_exit_subquery(emp_col: str, after_col: str, closing_expr: str,
                         next_entry_expr: str, select_col: str = 'x.id') -> str:
    """
    Returns a subquery string that finds the first exit log (column `select_col`)
    by the same employee after `after_col`, but BEFORE the next entry
    (if any) or the closing time.
    """
    return (
        f"(SELECT {select_col} "
        f" FROM library_exit_logs x "
        f" WHERE x.employee_code = {emp_col} "
        f"   AND x.log_date > {after_col} "
        f"   AND x.log_date <= COALESCE({next_entry_expr}, {closing_expr}) "
        f" ORDER BY x.log_date ASC "
        f" LIMIT 1)"
    )


# ============================================================================
# 1. Master Data Sync (MSSQL → MySQL)
# ============================================================================

def sync_library_master():
    """
    Fetch ALL master records from MSSQL and UPSERT into MySQL in batches.
    Uses parameterised executemany — no pandas, no row-by-row Python loop.
    """
    try:
        t0 = time.time()

        # ── Fetch from MSSQL ────────────────────────────────────────────
        with mssql_engine.connect() as src:
            rows = src.execute(text("""
                SELECT
                    EmployeeId,
                    [Student No.]       AS StudentNo,
                    EmployeeName,
                    EmployeeCode,
                    Batch,
                    Gender,
                    Designation,
                    Status,
                    CompanyFName,
                    DOB,
                    Email,
                    EmployeePhoto,
                    [RC Name]           AS RCName,
                    [Home Town]         AS HomeTown,
                    [Housing Block]     AS HousingBlock,
                    FatherName,
                    [Father Email ID]   AS FatherEmail,
                    [Father Mobile No.] AS FatherMobile,
                    MotherName,
                    [Mother Email ID]   AS MotherEmail,
                    [Mother Mobile No.] AS MotherMobile,
                    BLOODGROUP
                FROM StudentEmpStaffLibraryMaster
            """)).fetchall()

        if not rows:
            print(f"[{_ts()}] Master: 0 rows from source — skipped")
            return True

        # ── Batch upsert into MySQL ─────────────────────────────────────
        upsert_sql = text("""
            INSERT INTO library_master (
                employee_id, student_no, employee_name, employee_code,
                batch, gender, designation, status, company_name,
                dob, email, employee_photo,
                rc_name, home_town, housing_block,
                father_name, father_email, father_mobile,
                mother_name, mother_email, mother_mobile, blood_group
            ) VALUES (
                :employee_id, :student_no, :employee_name, :employee_code,
                :batch, :gender, :designation, :status, :company_name,
                :dob, :email, :employee_photo,
                :rc_name, :home_town, :housing_block,
                :father_name, :father_email, :father_mobile,
                :mother_name, :mother_email, :mother_mobile, :blood_group
            )
            ON DUPLICATE KEY UPDATE
                student_no     = VALUES(student_no),
                employee_name  = VALUES(employee_name),
                batch          = VALUES(batch),
                gender         = VALUES(gender),
                designation    = VALUES(designation),
                status         = VALUES(status),
                company_name   = VALUES(company_name),
                dob            = VALUES(dob),
                email          = VALUES(email),
                employee_photo = VALUES(employee_photo),
                rc_name        = VALUES(rc_name),
                home_town      = VALUES(home_town),
                housing_block  = VALUES(housing_block),
                father_name    = VALUES(father_name),
                father_email   = VALUES(father_email),
                father_mobile  = VALUES(father_mobile),
                mother_name    = VALUES(mother_name),
                mother_email   = VALUES(mother_email),
                mother_mobile  = VALUES(mother_mobile),
                blood_group    = VALUES(blood_group),
                updated_at     = CURRENT_TIMESTAMP
        """)

        # Build param dicts via list-comprehension (fast, no pandas)
        def _v(val):
            """Return None for empty/NULL values."""
            if val is None:
                return None
            if isinstance(val, str) and val.strip() == '':
                return None
            return val

        params = [
            {
                'employee_id':    r[0],
                'student_no':     _v(r[1]),
                'employee_name':  r[2],
                'employee_code':  r[3],
                'batch':          r[4],
                'gender':         r[5],
                'designation':    _v(r[6]),
                'status':         r[7],
                'company_name':   r[8],
                'dob':            _v(r[9]),
                'email':          _v(r[10]),
                'employee_photo': _v(r[11]),
                'rc_name':        _v(r[12]),
                'home_town':      _v(r[13]),
                'housing_block':  _v(r[14]),
                'father_name':    _v(r[15]),
                'father_email':   _v(r[16]),
                'father_mobile':  _v(r[17]),
                'mother_name':    _v(r[18]),
                'mother_email':   _v(r[19]),
                'mother_mobile':  _v(r[20]),
                'blood_group':    _v(r[21]),
            }
            for r in rows
        ]

        with mysql_engine.begin() as conn:
            for i in range(0, len(params), BATCH_SIZE):
                conn.execute(upsert_sql, params[i : i + BATCH_SIZE])

        elapsed = time.time() - t0
        print(f"[{_ts()}] ✅ Master: upserted {len(params)} records in {elapsed:.2f}s")

        _update_metadata(master_count=len(params))
        return True

    except Exception as e:
        print(f"[{_ts()}] ❌ Master sync error: {e}")
        traceback.print_exc()
        return False


# ============================================================================
# 2. Log Sync (Entry + Exit in one pass)
# ============================================================================

def sync_library_logs():
    """
    Fetch last-24h entry and exit logs from MSSQL, INSERT IGNORE into MySQL.
    Combined into a single function to halve MSSQL connection overhead.
    """
    try:
        t0 = time.time()

        # ── Fetch from MSSQL (both tables in one connection) ────────────
        with mssql_engine.connect() as src:
            entry_rows = src.execute(text("""
                SELECT DepartmentFName, Code, Name,
                       DeviceId, DeviceFName, LogDate
                FROM LibraryINData
                WHERE LogDate >= DATEADD(HOUR, -24, GETDATE())
                ORDER BY LogDate DESC
            """)).fetchall()

            exit_rows = src.execute(text("""
                SELECT DepartmentFName, Code, Name,
                       DeviceId, DeviceFName, LogDate
                FROM LibraryOUTData
                WHERE LogDate >= DATEADD(HOUR, -24, GETDATE())
                ORDER BY LogDate DESC
            """)).fetchall()

        entry_inserted = _bulk_insert_logs(entry_rows, 'library_entry_logs')
        exit_inserted  = _bulk_insert_logs(exit_rows,  'library_exit_logs')

        elapsed = time.time() - t0
        print(f"[{_ts()}] ✅ Logs: {entry_inserted} new entries, {exit_inserted} new exits "
              f"(fetched {len(entry_rows)}+{len(exit_rows)}) in {elapsed:.2f}s")

        _update_metadata(entry_count=entry_inserted, exit_count=exit_inserted)
        return True

    except Exception as e:
        print(f"[{_ts()}] ❌ Log sync error: {e}")
        traceback.print_exc()
        return False


def _bulk_insert_logs(rows, table_name: str) -> int:
    """INSERT IGNORE rows into the given log table. Returns inserted count."""
    if not rows:
        return 0

    sql = text(f"""
        INSERT IGNORE INTO {table_name}
            (department_name, employee_code, person_name,
             device_id, device_name, log_date)
        VALUES
            (:dept, :code, :name, :dev_id, :dev_name, :log_date)
    """)

    params = [
        {
            'dept':     r[0],
            'code':     r[1],
            'name':     r[2],
            'dev_id':   int(r[3]),
            'dev_name': r[4],
            'log_date': r[5],
        }
        for r in rows
    ]

    total_inserted = 0
    with mysql_engine.begin() as conn:
        for i in range(0, len(params), BATCH_SIZE):
            result = conn.execute(sql, params[i : i + BATCH_SIZE])
            total_inserted += result.rowcount

    return total_inserted


# ============================================================================
# 3. Session Computation
# ============================================================================

def compute_sessions():
    """
    Three-phase session computation:

    Phase 1 — Close active sessions on re-entry:
        If a person enters again while they have an active session (no exit
        between the two entries), close the session at the EARLIEST next-entry time.

    Phase 2 — Create sessions for NEW entry logs (not yet in library_sessions):
        For each unprocessed entry:
          • next_entry = earliest entry by same person after this one (within closing)
          • first_exit = earliest exit AFTER entry AND BEFORE next_entry (or closing)
          • exit_time  = first_exit ?? next_entry ?? NULL
          • status     = 'completed' if exit_time else 'active'

    Phase 3 — Update remaining active sessions where an exit has now appeared.
    """
    try:
        t0 = time.time()

        # Pre-build subquery fragments (these are pure SQL text, no injection risk)
        next_entry_si = _next_entry_subquery(
            's_inner.employee_code', 's_inner.entry_time', _CLOSE_SI,
            excluding_id='s_inner.entry_log_id'
        )
        next_entry_e = _next_entry_subquery(
            'e.employee_code', 'e.log_date', _CLOSE_E
        )
        exit_id_e     = _first_exit_subquery('e.employee_code', 'e.log_date', _CLOSE_E, next_entry_e, 'x.id')
        exit_date_e   = _first_exit_subquery('e.employee_code', 'e.log_date', _CLOSE_E, next_entry_e, 'x.log_date')
        exit_devid_e  = _first_exit_subquery('e.employee_code', 'e.log_date', _CLOSE_E, next_entry_e, 'x.device_id')
        exit_devname_e= _first_exit_subquery('e.employee_code', 'e.log_date', _CLOSE_E, next_entry_e, 'x.device_name')

        next_entry_s  = _next_entry_subquery(
            's_inner.employee_code', 's_inner.entry_time', _CLOSE_SI,
            excluding_id='s_inner.entry_log_id'
        )
        exit_id_s     = _first_exit_subquery('s_inner.employee_code', 's_inner.entry_time', _CLOSE_SI, next_entry_s, 'x.id')
        exit_date_s   = _first_exit_subquery('s_inner.employee_code', 's_inner.entry_time', _CLOSE_SI, next_entry_s, 'x.log_date')
        exit_devid_s  = _first_exit_subquery('s_inner.employee_code', 's_inner.entry_time', _CLOSE_SI, next_entry_s, 'x.device_id')
        exit_devname_s= _first_exit_subquery('s_inner.employee_code', 's_inner.entry_time', _CLOSE_SI, next_entry_s, 'x.device_name')

        with mysql_engine.begin() as conn:

            # ── Phase 1: Auto-close active sessions on re-entry ─────────
            # Find the EARLIEST re-entry per active session (only if there's
            # no actual exit between the session start and that re-entry).
            reentry_closed = conn.execute(text(f"""
                UPDATE library_sessions s
                INNER JOIN (
                    SELECT
                        s_inner.id AS session_id,
                        MIN(e2.log_date) AS earliest_reentry
                    FROM library_sessions s_inner
                    INNER JOIN library_entry_logs e2
                        ON  e2.employee_code = s_inner.employee_code
                        AND e2.log_date > s_inner.entry_time
                        AND e2.log_date <= {_CLOSE_SI}
                        AND e2.id != s_inner.entry_log_id
                    WHERE s_inner.session_status = 'active'
                      AND s_inner.exit_log_id IS NULL
                      AND NOT EXISTS (
                          SELECT 1 FROM library_exit_logs x
                          WHERE x.employee_code = s_inner.employee_code
                            AND x.log_date > s_inner.entry_time
                            AND x.log_date < e2.log_date
                      )
                    GROUP BY s_inner.id
                ) reentry ON s.id = reentry.session_id
                SET
                    s.exit_time        = reentry.earliest_reentry,
                    s.duration_minutes = TIMESTAMPDIFF(MINUTE, s.entry_time, reentry.earliest_reentry),
                    s.session_status   = 'completed',
                    s.updated_at       = CURRENT_TIMESTAMP
            """)).rowcount

            # ── Phase 2: Insert sessions for unprocessed entries ────────
            new_sessions = conn.execute(text(f"""
                INSERT IGNORE INTO library_sessions (
                    employee_code, person_name, department_name,
                    entry_log_id, entry_time, entry_device_id, entry_device_name,
                    exit_log_id, exit_time, exit_device_id, exit_device_name,
                    duration_minutes, session_status
                )
                SELECT
                    e.employee_code,
                    e.person_name,
                    e.department_name,
                    e.id,
                    e.log_date,
                    e.device_id,
                    e.device_name,

                    /* exit_log_id: actual exit log (NULL if closed by re-entry or still active) */
                    {exit_id_e},

                    /* exit_time: actual exit → else next-entry (re-entry close) → else NULL (active) */
                    COALESCE({exit_date_e}, {next_entry_e}),

                    /* exit_device_id: only from actual exit (not from re-entry) */
                    {exit_devid_e},

                    /* exit_device_name: only from actual exit */
                    {exit_devname_e},

                    /* duration_minutes */
                    TIMESTAMPDIFF(MINUTE, e.log_date,
                        COALESCE({exit_date_e}, {next_entry_e})
                    ),

                    /* session_status */
                    CASE
                        WHEN {exit_id_e} IS NOT NULL THEN 'completed'
                        WHEN {next_entry_e} IS NOT NULL THEN 'completed'
                        ELSE 'active'
                    END

                FROM library_entry_logs e
                WHERE NOT EXISTS (
                    SELECT 1 FROM library_sessions s WHERE s.entry_log_id = e.id
                )
                ORDER BY e.log_date DESC
            """)).rowcount

            # ── Phase 3: Update active sessions that now have a matching exit ──
            # Finds the earliest exit AFTER session start and BEFORE any next entry or closing.
            updated_sessions = conn.execute(text(f"""
                UPDATE library_sessions s
                INNER JOIN (
                    SELECT
                        s_inner.id         AS session_id,
                        {exit_id_s}        AS exit_id,
                        {exit_date_s}      AS exit_date,
                        {exit_devid_s}     AS exit_dev_id,
                        {exit_devname_s}   AS exit_dev_name
                    FROM library_sessions s_inner
                    WHERE s_inner.session_status = 'active'
                      AND s_inner.exit_log_id IS NULL
                      AND {exit_id_s} IS NOT NULL
                ) matched ON s.id = matched.session_id
                SET
                    s.exit_log_id      = matched.exit_id,
                    s.exit_time        = matched.exit_date,
                    s.exit_device_id   = matched.exit_dev_id,
                    s.exit_device_name = matched.exit_dev_name,
                    s.duration_minutes = TIMESTAMPDIFF(MINUTE, s.entry_time, matched.exit_date),
                    s.session_status   = 'completed',
                    s.updated_at       = CURRENT_TIMESTAMP
            """)).rowcount

        elapsed = time.time() - t0
        parts = []
        if new_sessions:     parts.append(f"{new_sessions} new")
        if updated_sessions: parts.append(f"{updated_sessions} updated")
        if reentry_closed:   parts.append(f"{reentry_closed} reentry-closed")
        msg = ', '.join(parts) if parts else 'no changes'
        print(f"[{_ts()}] ✅ Sessions: {msg} in {elapsed:.2f}s")
        return True

    except Exception as e:
        print(f"[{_ts()}] ❌ Session compute error: {e}")
        traceback.print_exc()
        return False


# ============================================================================
# 4. Auto-Close Expired Sessions
# ============================================================================

def auto_close_sessions():
    """
    Close sessions that are still 'active' past library closing time (2 AM).

    Rule 1: Entry 02:00–23:59 on day D  →  close at D+1 02:00
    Rule 2: Entry 00:00–01:59 on day D  →  close at D 02:00

    These are marked 'anomaly' (person forgot to check out).
    """
    try:
        with mysql_engine.begin() as conn:

            # Rule 1: Entries at 02:00+ whose closing (next day 02:00) has passed
            old_closed = conn.execute(text("""
                UPDATE library_sessions
                SET
                    exit_time        = DATE_ADD(DATE(entry_time), INTERVAL 26 HOUR),
                    session_status   = 'anomaly',
                    duration_minutes = TIMESTAMPDIFF(MINUTE, entry_time,
                                        DATE_ADD(DATE(entry_time), INTERVAL 26 HOUR)),
                    updated_at       = CURRENT_TIMESTAMP
                WHERE session_status = 'active'
                  AND exit_log_id IS NULL
                  AND HOUR(entry_time) >= 2
                  AND NOW() >= DATE_ADD(DATE(entry_time), INTERVAL 26 HOUR)
            """)).rowcount

            # Rule 2: Entries 00:00–01:59 whose closing (same day 02:00) has passed
            midnight_closed = conn.execute(text("""
                UPDATE library_sessions
                SET
                    exit_time        = DATE(entry_time) + INTERVAL 2 HOUR,
                    session_status   = 'anomaly',
                    duration_minutes = TIMESTAMPDIFF(MINUTE, entry_time,
                                        DATE(entry_time) + INTERVAL 2 HOUR),
                    updated_at       = CURRENT_TIMESTAMP
                WHERE session_status = 'active'
                  AND exit_log_id IS NULL
                  AND HOUR(entry_time) >= 0
                  AND HOUR(entry_time) < 2
                  AND NOW() >= DATE(entry_time) + INTERVAL 2 HOUR
            """)).rowcount

            total = old_closed + midnight_closed
            if total > 0:
                print(f"[{_ts()}] ⚠️  Auto-closed {total} sessions "
                      f"(old: {old_closed}, midnight: {midnight_closed})")

        return True

    except Exception as e:
        print(f"[{_ts()}] ❌ Auto-close error: {e}")
        traceback.print_exc()
        return False


# ============================================================================
# Metadata
# ============================================================================

def _update_metadata(master_count=None, entry_count=None, exit_count=None):
    """Update sync_metadata row (parameterised, safe — no SQL injection)."""
    try:
        sets = ["updated_at = NOW()"]
        params = {}

        if master_count is not None:
            sets.append("last_master_sync = NOW()")
            sets.append("master_record_count = :mc")
            params['mc'] = master_count
        if entry_count is not None:
            sets.append("last_entry_sync = NOW()")
            sets.append("entry_record_count = :ec")
            params['ec'] = entry_count
        if exit_count is not None:
            sets.append("last_exit_sync = NOW()")
            sets.append("exit_record_count = :xc")
            params['xc'] = exit_count

        sql = text(f"UPDATE sync_metadata SET {', '.join(sets)} WHERE id = 1")

        with mysql_engine.begin() as c:
            c.execute(sql, params)
    except Exception as e:
        print(f"[{_ts()}] ⚠️  Metadata update error: {e}")


def _ensure_metadata_row():
    """Create sync_metadata row 1 if it doesn't exist."""
    try:
        with mysql_engine.begin() as conn:
            result = conn.execute(text("SELECT id FROM sync_metadata WHERE id = 1"))
            if not result.fetchone():
                conn.execute(text(
                    "INSERT INTO sync_metadata (id, updated_at) VALUES (1, NOW())"
                ))
    except Exception:
        pass  # Table might not have all columns; acceptable on first run


# ============================================================================
# Connection Test
# ============================================================================

def test_connections() -> bool:
    """Verify both database connections."""
    ok = True
    try:
        with mssql_engine.connect() as c:
            c.execute(text("SELECT 1"))
        print("✅ MSSQL connection OK")
    except Exception as e:
        print(f"❌ MSSQL connection FAILED: {e}")
        ok = False

    try:
        with mysql_engine.connect() as c:
            c.execute(text("SELECT 1"))
        print("✅ MySQL connection OK")
    except Exception as e:
        print(f"❌ MySQL connection FAILED: {e}")
        ok = False

    return ok


# ============================================================================
# Scheduler
# ============================================================================

class TaskScheduler:
    """Lightweight task scheduler with independent intervals per task."""

    def __init__(self):
        self._tasks = {}    # name → {interval, func}
        self._last  = {}    # name → last-run epoch

    def add(self, name: str, interval_sec: int, func):
        self._tasks[name] = {'interval': interval_sec, 'func': func}
        self._last[name]  = 0  # run immediately on first tick

    def tick(self):
        """Run any tasks that are due. Returns False if no tasks exist."""
        now = time.time()
        for name, task in self._tasks.items():
            if now - self._last[name] >= task['interval']:
                self._last[name] = now
                try:
                    task['func']()
                except Exception as e:
                    print(f"[{_ts()}] ❌ Task '{name}' failed: {e}")
                    traceback.print_exc()
        return bool(self._tasks)


# ============================================================================
# Main
# ============================================================================

if __name__ == "__main__":
    print(f"""
    ═══════════════════════════════════════════════════════════════
    Library Sync — Optimized v2
    ═══════════════════════════════════════════════════════════════
    Master sync  : every {MASTER_SYNC_INTERVAL}s
    Log sync     : every {LOG_SYNC_INTERVAL}s
    Sessions     : every {SESSION_COMPUTE_INTERVAL}s
    Auto-close   : every {AUTO_CLOSE_INTERVAL}s

    Press Ctrl+C to stop
    ═══════════════════════════════════════════════════════════════
    """)

    if not test_connections():
        print("\n❌ Cannot proceed — fix database connectivity first.")
        sys.exit(1)

    _ensure_metadata_row()

    # Register tasks
    sched = TaskScheduler()
    sched.add('master_sync',     MASTER_SYNC_INTERVAL,     sync_library_master)
    sched.add('log_sync',        LOG_SYNC_INTERVAL,        sync_library_logs)
    sched.add('session_compute', SESSION_COMPUTE_INTERVAL, compute_sessions)
    sched.add('auto_close',      AUTO_CLOSE_INTERVAL,      auto_close_sessions)

    print(f"[{_ts()}] Service started — running initial sync now…\n")

    # Run all tasks immediately on startup (ensures no stale / missing data)
    sync_library_master()
    sync_library_logs()
    compute_sessions()
    auto_close_sessions()
    print(f"\n[{_ts()}] Initial sync complete. Entering scheduled loop…\n")

    try:
        while running:
            sched.tick()
            time.sleep(0.5)
    except KeyboardInterrupt:
        pass
    finally:
        print(f"\n[{_ts()}] Shutting down…")
        mssql_engine.dispose()
        mysql_engine.dispose()
        print(f"[{_ts()}] ✅ Shutdown complete.")

