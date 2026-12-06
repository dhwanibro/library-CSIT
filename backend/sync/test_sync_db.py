"""Tests for the Python sync jobs against the library_test schema (built by the backend's jest setup
or `DB_SCHEMA=library_test npm run db:migrate`)."""
from datetime import datetime

import pytest
from sqlalchemy import text

from db import MissingConfig, mssql_engine, pg_engine
from library_sync import insert_logs, main as sync_main, master_rows_to_params, run_session_cycle, upsert_master
from maintenance import counts_in_range, delete_range


@pytest.fixture(scope="module")
def engine():
    eng = pg_engine("library_test")
    with eng.connect() as c:
        has_fn = c.execute(text(
            "SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace "
            "WHERE n.nspname = 'library_test' AND p.proname = 'compute_library_sessions'")).first()
    if not has_fn:
        pytest.skip("library_test schema not migrated (run the backend tests or db:migrate first)")
    yield eng
    eng.dispose()


@pytest.fixture(autouse=True)
def clean(engine):
    with engine.begin() as c:
        c.execute(text("TRUNCATE library_sessions, library_entry_logs, library_exit_logs, library_master RESTART IDENTITY CASCADE"))


def log(code, when):
    return ("UGLE2024", code, f"Person {code}", 1, "Library IN-1", datetime.fromisoformat(when))


def session_rows(engine):
    with engine.connect() as c:
        return [tuple(r) for r in c.execute(text(
            "SELECT employee_code, session_status, duration_minutes FROM library_sessions ORDER BY entry_time"))]


def test_sessions_and_upserts_via_python(engine):
    assert insert_logs(engine, [log("P1", "2026-12-01 10:00")], "library_entry_logs") == 1
    assert insert_logs(engine, [log("P1", "2026-12-01 11:00")], "library_exit_logs") == 1
    assert insert_logs(engine, [log("P1", "2026-12-01 10:00")], "library_entry_logs") == 0  # duplicate ignored
    run_session_cycle(engine)
    assert session_rows(engine) == [("P1", "completed", 60)]


def test_master_upsert_updates_in_place(engine):
    row = [7, "S7", "Asha", "C7", "UGLE2024", "Female", "", "Active", "FLAME", None, "", None,
           None, None, None, None, None, None, None, None, None, None]
    upsert_master(engine, master_rows_to_params([row]))
    row[4] = "UGLE2025"
    upsert_master(engine, master_rows_to_params([row]))
    with engine.connect() as c:
        got = c.execute(text("SELECT batch, designation, email FROM library_master")).all()
    assert [tuple(g) for g in got] == [("UGLE2025", None, None)]  # blanks stored as NULL


def test_maintenance_delete_range(engine):
    insert_logs(engine, [log("P2", "2026-01-05 10:00")], "library_entry_logs")
    insert_logs(engine, [log("P2", "2026-02-05 10:00")], "library_entry_logs")
    run_session_cycle(engine)
    start, end = datetime(2026, 1, 1).date(), datetime(2026, 1, 31).date()
    assert counts_in_range(engine, start, end) == {"library_sessions": 1, "library_entry_logs": 1, "library_exit_logs": 0}
    delete_range(engine, start, end, yes=True)
    assert counts_in_range(engine, start, end)["library_entry_logs"] == 0
    assert len(session_rows(engine)) == 1


def test_missing_essl_config_is_a_clear_error(monkeypatch, capsys):
    for k in ("ESSL_HOST", "ESSL_DATABASE", "ESSL_USER", "ESSL_PASSWORD"):
        monkeypatch.delenv(k, raising=False)
    with pytest.raises(MissingConfig, match="ESSL_HOST"):
        mssql_engine()
    assert sync_main(["--once"]) == 2
    assert "eSSL is not configured" in capsys.readouterr().err
