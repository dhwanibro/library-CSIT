"""Database connections for the sync jobs.

PostgreSQL settings come from backend/.env (DB_*), the same file the API reads.
eSSL (SQL Server) settings come from ESSL_* in the same file.
"""
import os
import re
from pathlib import Path
from urllib.parse import quote_plus

import sqlalchemy
from dotenv import load_dotenv

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(ENV_FILE)

_SCHEMA_RE = re.compile(r"^[a-z_][a-z0-9_]*$")
ESSL_KEYS = ("ESSL_HOST", "ESSL_DATABASE", "ESSL_USER", "ESSL_PASSWORD")


class MissingConfig(RuntimeError):
    """A required setting is not present in backend/.env."""


def pg_engine(schema: str | None = None) -> sqlalchemy.Engine:
    """Engine for library_db. Sessions use IST and the given schema (default DB_SCHEMA or public)."""
    schema = schema or os.getenv("DB_SCHEMA") or "public"
    if not _SCHEMA_RE.match(schema):
        raise ValueError(f"invalid schema {schema!r}")
    missing = [k for k in ("DB_NAME", "DB_USER", "DB_PASSWORD") if not os.getenv(k)]
    if missing:
        raise MissingConfig(f"missing {', '.join(missing)} in {ENV_FILE}")
    url = (
        f"postgresql+psycopg://{quote_plus(os.environ['DB_USER'])}:{quote_plus(os.environ['DB_PASSWORD'])}"
        f"@{os.getenv('DB_HOST', 'localhost')}:{os.getenv('DB_PORT', '5432')}/{os.environ['DB_NAME']}"
    )
    return sqlalchemy.create_engine(
        url,
        pool_size=5,
        max_overflow=10,
        pool_pre_ping=True,
        connect_args={"options": f"-c search_path={schema} -c TimeZone=Asia/Kolkata"},
    )


def mssql_engine() -> sqlalchemy.Engine:
    """Engine for the eSSL attendance server (read-only use)."""
    missing = [k for k in ESSL_KEYS if not os.getenv(k)]
    if missing:
        raise MissingConfig(f"eSSL is not configured: set {', '.join(missing)} in {ENV_FILE}")
    driver = os.getenv("ESSL_DRIVER", "ODBC Driver 18 for SQL Server").replace(" ", "+")
    url = (
        f"mssql+pyodbc://{quote_plus(os.environ['ESSL_USER'])}:{quote_plus(os.environ['ESSL_PASSWORD'])}"
        f"@{os.environ['ESSL_HOST']}:{os.getenv('ESSL_PORT', '1433')}/{os.environ['ESSL_DATABASE']}"
        f"?driver={driver}&TrustServerCertificate=yes"
    )
    return sqlalchemy.create_engine(url, pool_size=3, max_overflow=5, pool_pre_ping=True)
