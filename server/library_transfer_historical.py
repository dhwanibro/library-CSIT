#!/usr/bin/env python3
"""
Library Historical Data Transfer Script
========================================
Transfers historical library data from MSSQL to MySQL for a specific date range
Strictly follows the logic from library_sync.py:
  1. Syncs entry logs to library_entry_logs
  2. Syncs exit logs to library_exit_logs
  3. Computes sessions using the SAME SQL logic as library_sync.py
  4. Auto-closes sessions at 2 AM using the SAME logic

This script does NOT manually pair entries/exits - it uses the exact SQL from library_sync.py
"""

import sqlalchemy
from sqlalchemy import text
from datetime import datetime
from urllib.parse import quote_plus
import sys
import traceback
from dotenv import load_dotenv
import os

# Load environment variables
load_dotenv()

# ============================================================================
# Configuration
# ============================================================================

# MSSQL Connection (ESSL Source)
MSSQL_CONFIG = {
    'host': os.getenv('ESSL_HOST'),
    'port': int(os.getenv('ESSL_PORT')),
    'database': os.getenv('ESSL_DATABASE'),
    'user': os.getenv('ESSL_USER'),
    'password': os.getenv('ESSL_PASSWORD'),
    'driver': os.getenv('ESSL_DRIVER', 'ODBC Driver 18 for SQL Server')  # Default driver is reasonable
}

# MySQL Connection (Local Library Database)
MYSQL_CONFIG = {
    'host': os.getenv('DB_HOST'),
    'port': int(os.getenv('DB_PORT')),
    'database': os.getenv('DB_NAME'),
    'user': os.getenv('DB_USER'),
    'password': os.getenv('DB_PASSWORD'),
    'charset': 'utf8mb4'
}

# ============================================================================
# Database Connections
# ============================================================================

print("=" * 80)
print("Library Historical Data Transfer Script")
print("Following library_sync.py logic STRICTLY")
print("=" * 80)

# MSSQL connection string
mssql_url = (
    f"mssql+pyodbc://{MSSQL_CONFIG['user']}:{MSSQL_CONFIG['password']}"
    f"@{MSSQL_CONFIG['host']}:{MSSQL_CONFIG['port']}/{MSSQL_CONFIG['database']}"
    f"?driver={MSSQL_CONFIG['driver'].replace(' ', '+')}&TrustServerCertificate=yes"
)
mssql_engine = sqlalchemy.create_engine(mssql_url)

# MySQL connection string with URL-encoded password
mysql_url = (
    f"mysql+mysqlconnector://{MYSQL_CONFIG['user']}:{quote_plus(MYSQL_CONFIG['password'])}"
    f"@{MYSQL_CONFIG['host']}:{MYSQL_CONFIG['port']}/{MYSQL_CONFIG['database']}"
    f"?charset={MYSQL_CONFIG['charset']}"
)
mysql_engine = sqlalchemy.create_engine(mysql_url, pool_pre_ping=True)

# ============================================================================
# Helper Functions
# ============================================================================

def test_connections():
    """Test database connections"""
    print("\nTesting database connections...")
    try:
        with mssql_engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        print("✅ MSSQL connection successful")
    except Exception as e:
        print(f"❌ MSSQL connection failed: {e}")
        return False
    
    try:
        with mysql_engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        print("✅ MySQL connection successful")
    except Exception as e:
        print(f"❌ MySQL connection failed: {e}")
        return False
    
    return True

def get_date_range():
    """Get date range from user input"""
    print("\n" + "=" * 80)
    print("Enter Date Range for Historical Data Transfer")
    print("=" * 80)
    
    while True:
        try:
            start_date_str = input("\nEnter START date (YYYY-MM-DD): ").strip()
            start_date = datetime.strptime(start_date_str, '%Y-%m-%d')
            break
        except ValueError:
            print("❌ Invalid date format. Please use YYYY-MM-DD")
    
    while True:
        try:
            end_date_str = input("Enter END date (YYYY-MM-DD): ").strip()
            end_date = datetime.strptime(end_date_str, '%Y-%m-%d')
            if end_date < start_date:
                print("❌ End date must be after start date")
                continue
            break
        except ValueError:
            print("❌ Invalid date format. Please use YYYY-MM-DD")
    
    # Set to end of day for end_date
    end_date = end_date.replace(hour=23, minute=59, second=59)
    
    print(f"\n📅 Transfer range: {start_date.date()} to {end_date.date()}")
    days = (end_date - start_date).days + 1
    print(f"📊 Total days: {days}")
    
    confirm = input("\nProceed with transfer? (yes/no): ").strip().lower()
    if confirm not in ['yes', 'y']:
        print("❌ Transfer cancelled")
        sys.exit(0)
    
    return start_date, end_date

def sync_entry_logs(start_date, end_date):
    """Sync LibraryINData to library_entry_logs - EXACT logic from library_sync.py"""
    try:
        print(f"\n📥 Syncing entry logs from MSSQL...")
        
        # Fetch from MSSQL for date range
        query = f"""
        SELECT 
            DepartmentFName,
            Code,
            Name,
            DeviceId,
            DeviceFName,
            LogDate
        FROM LibraryINData
        WHERE LogDate >= '{start_date.strftime('%Y-%m-%d %H:%M:%S')}'
          AND LogDate <= '{end_date.strftime('%Y-%m-%d %H:%M:%S')}'
        ORDER BY LogDate DESC
        """
        
        with mssql_engine.connect() as mssql_conn:
            result = mssql_conn.execute(text(query))
            rows = result.fetchall()
        
        if not rows:
            print("⚠️  No entry logs found for the specified date range")
            return 0
        
        print(f"   Found {len(rows)} entry logs in MSSQL")
        
        # Insert into MySQL with INSERT IGNORE (same as library_sync.py)
        insert_sql = text("""
            INSERT IGNORE INTO library_entry_logs 
            (department_name, employee_code, person_name, device_id, device_name, log_date)
            VALUES 
            (:department_name, :employee_code, :person_name, :device_id, :device_name, :log_date)
        """)
        
        inserted_count = 0
        with mysql_engine.begin() as mysql_conn:
            for row in rows:
                result = mysql_conn.execute(insert_sql, {
                    'department_name': row[0] if row[0] else '',
                    'employee_code': row[1],
                    'person_name': row[2],
                    'device_id': row[3],
                    'device_name': row[4],
                    'log_date': row[5]
                })
                if result.rowcount > 0:
                    inserted_count += 1
        
        print(f"✅ Inserted {inserted_count} new entry logs (skipped {len(rows) - inserted_count} duplicates)")
        return inserted_count
        
    except Exception as e:
        print(f"❌ Error syncing entry logs: {e}")
        traceback.print_exc()
        return 0

def sync_exit_logs(start_date, end_date):
    """Sync LibraryOUTData to library_exit_logs - EXACT logic from library_sync.py"""
    try:
        print(f"\n📤 Syncing exit logs from MSSQL...")
        
        # Fetch from MSSQL for date range
        query = f"""
        SELECT 
            DepartmentFName,
            Code,
            Name,
            DeviceId,
            DeviceFName,
            LogDate
        FROM LibraryOUTData
        WHERE LogDate >= '{start_date.strftime('%Y-%m-%d %H:%M:%S')}'
          AND LogDate <= '{end_date.strftime('%Y-%m-%d %H:%M:%S')}'
        ORDER BY LogDate DESC
        """
        
        with mssql_engine.connect() as mssql_conn:
            result = mssql_conn.execute(text(query))
            rows = result.fetchall()
        
        if not rows:
            print("⚠️  No exit logs found for the specified date range")
            return 0
        
        print(f"   Found {len(rows)} exit logs in MSSQL")
        
        # Insert into MySQL with INSERT IGNORE (same as library_sync.py)
        insert_sql = text("""
            INSERT IGNORE INTO library_exit_logs 
            (department_name, employee_code, person_name, device_id, device_name, log_date)
            VALUES 
            (:department_name, :employee_code, :person_name, :device_id, :device_name, :log_date)
        """)
        
        inserted_count = 0
        with mysql_engine.begin() as mysql_conn:
            for row in rows:
                result = mysql_conn.execute(insert_sql, {
                    'department_name': row[0] if row[0] else '',
                    'employee_code': row[1],
                    'person_name': row[2],
                    'device_id': row[3],
                    'device_name': row[4],
                    'log_date': row[5]
                })
                if result.rowcount > 0:
                    inserted_count += 1
        
        print(f"✅ Inserted {inserted_count} new exit logs (skipped {len(rows) - inserted_count} duplicates)")
        return inserted_count
        
    except Exception as e:
        print(f"❌ Error syncing exit logs: {e}")
        traceback.print_exc()
        return 0

def compute_sessions():
    """Compute sessions using EXACT SQL from library_sync.py compute_sessions()"""
    try:
        print(f"\n🔄 Computing sessions using library_sync.py SQL logic...")
        
        with mysql_engine.begin() as conn:
            # EXACT SQL from library_sync.py - Insert sessions from entry logs
            result = conn.execute(text("""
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
                    e.id as entry_log_id,
                    e.log_date as entry_time,
                    e.device_id as entry_device_id,
                    e.device_name as entry_device_name,
                    -- Check for actual exit log first
                    (
                        SELECT x.id 
                        FROM library_exit_logs x 
                        WHERE x.employee_code = e.employee_code 
                          AND x.log_date > e.log_date
                          AND x.log_date <= CASE 
                              WHEN HOUR(e.log_date) >= 0 AND HOUR(e.log_date) < 2 
                              THEN DATE(e.log_date) + INTERVAL 2 HOUR
                              ELSE DATE_ADD(DATE(e.log_date), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                          END
                          AND x.log_date < COALESCE(
                              (SELECT e2.log_date FROM library_entry_logs e2 
                               WHERE e2.employee_code = e.employee_code 
                               AND e2.log_date > e.log_date 
                               AND e2.log_date <= CASE 
                                   WHEN HOUR(e.log_date) >= 0 AND HOUR(e.log_date) < 2 
                                   THEN DATE(e.log_date) + INTERVAL 2 HOUR
                                   ELSE DATE_ADD(DATE(e.log_date), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                               END
                               ORDER BY e2.log_date LIMIT 1),
                              CASE 
                                  WHEN HOUR(e.log_date) >= 0 AND HOUR(e.log_date) < 2 
                                  THEN DATE(e.log_date) + INTERVAL 2 HOUR
                                  ELSE DATE_ADD(DATE(e.log_date), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                              END
                          )
                        ORDER BY x.log_date ASC
                        LIMIT 1
                    ) as exit_log_id,
                    -- Exit time: actual exit OR next entry (only if before 2 AM closing)
                    COALESCE(
                        (SELECT x.log_date 
                         FROM library_exit_logs x 
                         WHERE x.employee_code = e.employee_code 
                           AND x.log_date > e.log_date
                           AND x.log_date <= CASE 
                               WHEN HOUR(e.log_date) >= 0 AND HOUR(e.log_date) < 2 
                               THEN DATE(e.log_date) + INTERVAL 2 HOUR
                               ELSE DATE_ADD(DATE(e.log_date), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                           END
                           AND x.log_date < COALESCE(
                               (SELECT e2.log_date FROM library_entry_logs e2 
                                WHERE e2.employee_code = e.employee_code 
                                AND e2.log_date > e.log_date 
                                AND e2.log_date <= CASE 
                                    WHEN HOUR(e.log_date) >= 0 AND HOUR(e.log_date) < 2 
                                    THEN DATE(e.log_date) + INTERVAL 2 HOUR
                                    ELSE DATE_ADD(DATE(e.log_date), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                                END
                                ORDER BY e2.log_date LIMIT 1),
                               CASE 
                                   WHEN HOUR(e.log_date) >= 0 AND HOUR(e.log_date) < 2 
                                   THEN DATE(e.log_date) + INTERVAL 2 HOUR
                                   ELSE DATE_ADD(DATE(e.log_date), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                               END
                           )
                         ORDER BY x.log_date ASC
                         LIMIT 1),
                        (SELECT e2.log_date FROM library_entry_logs e2 
                         WHERE e2.employee_code = e.employee_code 
                         AND e2.log_date > e.log_date 
                         AND e2.log_date <= CASE 
                             WHEN HOUR(e.log_date) >= 0 AND HOUR(e.log_date) < 2 
                             THEN DATE(e.log_date) + INTERVAL 2 HOUR
                             ELSE DATE_ADD(DATE(e.log_date), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                         END
                         ORDER BY e2.log_date LIMIT 1)
                    ) as exit_time,
                    (
                        SELECT x.device_id 
                        FROM library_exit_logs x 
                        WHERE x.employee_code = e.employee_code 
                          AND x.log_date > e.log_date
                          AND x.log_date <= CASE 
                              WHEN HOUR(e.log_date) >= 0 AND HOUR(e.log_date) < 2 
                              THEN DATE(e.log_date) + INTERVAL 2 HOUR
                              ELSE DATE_ADD(DATE(e.log_date), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                          END
                          AND x.log_date < COALESCE(
                              (SELECT e2.log_date FROM library_entry_logs e2 
                               WHERE e2.employee_code = e.employee_code 
                               AND e2.log_date > e.log_date 
                               AND e2.log_date <= CASE 
                                   WHEN HOUR(e.log_date) >= 0 AND HOUR(e.log_date) < 2 
                                   THEN DATE(e.log_date) + INTERVAL 2 HOUR
                                   ELSE DATE_ADD(DATE(e.log_date), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                               END
                               ORDER BY e2.log_date LIMIT 1),
                              CASE 
                                  WHEN HOUR(e.log_date) >= 0 AND HOUR(e.log_date) < 2 
                                  THEN DATE(e.log_date) + INTERVAL 2 HOUR
                                  ELSE DATE_ADD(DATE(e.log_date), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                              END
                          )
                        ORDER BY x.log_date ASC
                        LIMIT 1
                    ) as exit_device_id,
                    (
                        SELECT x.device_name 
                        FROM library_exit_logs x 
                        WHERE x.employee_code = e.employee_code 
                          AND x.log_date > e.log_date
                          AND x.log_date <= CASE 
                              WHEN HOUR(e.log_date) >= 0 AND HOUR(e.log_date) < 2 
                              THEN DATE(e.log_date) + INTERVAL 2 HOUR
                              ELSE DATE_ADD(DATE(e.log_date), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                          END
                          AND x.log_date < COALESCE(
                              (SELECT e2.log_date FROM library_entry_logs e2 
                               WHERE e2.employee_code = e.employee_code 
                               AND e2.log_date > e.log_date 
                               AND e2.log_date <= CASE 
                                   WHEN HOUR(e.log_date) >= 0 AND HOUR(e.log_date) < 2 
                                   THEN DATE(e.log_date) + INTERVAL 2 HOUR
                                   ELSE DATE_ADD(DATE(e.log_date), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                               END
                               ORDER BY e2.log_date LIMIT 1),
                              CASE 
                                  WHEN HOUR(e.log_date) >= 0 AND HOUR(e.log_date) < 2 
                                  THEN DATE(e.log_date) + INTERVAL 2 HOUR
                                  ELSE DATE_ADD(DATE(e.log_date), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                              END
                          )
                        ORDER BY x.log_date ASC
                        LIMIT 1
                    ) as exit_device_name,
                    TIMESTAMPDIFF(MINUTE, e.log_date, 
                        COALESCE(
                            (SELECT x.log_date 
                             FROM library_exit_logs x 
                             WHERE x.employee_code = e.employee_code 
                               AND x.log_date > e.log_date
                               AND x.log_date <= CASE 
                                   WHEN HOUR(e.log_date) >= 0 AND HOUR(e.log_date) < 2 
                                   THEN DATE(e.log_date) + INTERVAL 2 HOUR
                                   ELSE DATE_ADD(DATE(e.log_date), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                               END
                               AND x.log_date < COALESCE(
                                   (SELECT e2.log_date FROM library_entry_logs e2 
                                    WHERE e2.employee_code = e.employee_code 
                                    AND e2.log_date > e.log_date 
                                    AND e2.log_date <= CASE 
                                        WHEN HOUR(e.log_date) >= 0 AND HOUR(e.log_date) < 2 
                                        THEN DATE(e.log_date) + INTERVAL 2 HOUR
                                        ELSE DATE_ADD(DATE(e.log_date), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                                    END
                                    ORDER BY e2.log_date LIMIT 1),
                                   CASE 
                                       WHEN HOUR(e.log_date) >= 0 AND HOUR(e.log_date) < 2 
                                       THEN DATE(e.log_date) + INTERVAL 2 HOUR
                                       ELSE DATE_ADD(DATE(e.log_date), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                                   END
                               )
                             ORDER BY x.log_date ASC
                             LIMIT 1),
                            (SELECT e2.log_date FROM library_entry_logs e2 
                             WHERE e2.employee_code = e.employee_code 
                             AND e2.log_date > e.log_date 
                             AND e2.log_date <= CASE 
                                 WHEN HOUR(e.log_date) >= 0 AND HOUR(e.log_date) < 2 
                                 THEN DATE(e.log_date) + INTERVAL 2 HOUR
                                 ELSE DATE_ADD(DATE(e.log_date), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                             END
                             ORDER BY e2.log_date LIMIT 1)
                        )
                    ) as duration_minutes,
                    CASE 
                        WHEN (
                            SELECT x.log_date 
                            FROM library_exit_logs x 
                            WHERE x.employee_code = e.employee_code 
                              AND x.log_date > e.log_date
                              AND x.log_date <= CASE 
                                  WHEN HOUR(e.log_date) >= 0 AND HOUR(e.log_date) < 2 
                                  THEN DATE(e.log_date) + INTERVAL 2 HOUR
                                  ELSE DATE_ADD(DATE(e.log_date), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                              END
                              AND x.log_date < COALESCE(
                                  (SELECT e2.log_date FROM library_entry_logs e2 
                                   WHERE e2.employee_code = e.employee_code 
                                   AND e2.log_date > e.log_date 
                                   AND e2.log_date <= CASE 
                                       WHEN HOUR(e.log_date) >= 0 AND HOUR(e.log_date) < 2 
                                       THEN DATE(e.log_date) + INTERVAL 2 HOUR
                                       ELSE DATE_ADD(DATE(e.log_date), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                                   END
                                   ORDER BY e2.log_date LIMIT 1),
                                  CASE 
                                      WHEN HOUR(e.log_date) >= 0 AND HOUR(e.log_date) < 2 
                                      THEN DATE(e.log_date) + INTERVAL 2 HOUR
                                      ELSE DATE_ADD(DATE(e.log_date), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                                  END
                              )
                            ORDER BY x.log_date ASC
                            LIMIT 1
                        ) IS NOT NULL 
                        OR (SELECT e2.log_date FROM library_entry_logs e2 
                            WHERE e2.employee_code = e.employee_code 
                            AND e2.log_date > e.log_date 
                            AND e2.log_date <= CASE 
                                WHEN HOUR(e.log_date) >= 0 AND HOUR(e.log_date) < 2 
                                THEN DATE(e.log_date) + INTERVAL 2 HOUR
                                ELSE DATE_ADD(DATE(e.log_date), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                            END
                            ORDER BY e2.log_date LIMIT 1) IS NOT NULL
                        THEN 'completed'
                        ELSE 'active'
                    END as session_status
                FROM library_entry_logs e
                ORDER BY e.log_date DESC
            """))
            
            new_sessions = result.rowcount
            print(f"✅ Computed {new_sessions} new sessions")
            
        return new_sessions
        
    except Exception as e:
        print(f"❌ Error computing sessions: {e}")
        traceback.print_exc()
        return 0

def auto_close_sessions():
    """Auto-close sessions at 2 AM - EXACT logic from library_sync.py"""
    try:
        print(f"\n⏰ Auto-closing sessions at library closing time (2 AM)...")
        
        with mysql_engine.begin() as conn:
            # EXACT SQL from library_sync.py - Close old sessions
            result = conn.execute(text("""
                UPDATE library_sessions
                SET 
                    exit_time = DATE_ADD(DATE(entry_time), INTERVAL 1 DAY) + INTERVAL 2 HOUR,
                    session_status = 'anomaly',
                    duration_minutes = TIMESTAMPDIFF(MINUTE, entry_time, 
                        DATE_ADD(DATE(entry_time), INTERVAL 1 DAY) + INTERVAL 2 HOUR),
                    updated_at = CURRENT_TIMESTAMP
                WHERE session_status = 'active'
                  AND DATE(entry_time) < CURDATE()
                  AND exit_log_id IS NULL
            """))
            
            old_sessions_closed = result.rowcount
            
            # EXACT SQL from library_sync.py - Close midnight sessions
            result = conn.execute(text("""
                UPDATE library_sessions
                SET 
                    exit_time = DATE(entry_time) + INTERVAL 2 HOUR,
                    session_status = 'anomaly',
                    duration_minutes = TIMESTAMPDIFF(MINUTE, entry_time, 
                        DATE(entry_time) + INTERVAL 2 HOUR),
                    updated_at = CURRENT_TIMESTAMP
                WHERE session_status = 'active'
                  AND HOUR(entry_time) >= 0 
                  AND HOUR(entry_time) < 2
                  AND NOW() > DATE(entry_time) + INTERVAL 2 HOUR
                  AND exit_log_id IS NULL
            """))
            
            midnight_sessions_closed = result.rowcount
            
            total_closed = old_sessions_closed + midnight_sessions_closed
            
            if total_closed > 0:
                print(f"✅ Auto-closed {total_closed} sessions")
                if old_sessions_closed > 0:
                    print(f"   - {old_sessions_closed} from previous days")
                if midnight_sessions_closed > 0:
                    print(f"   - {midnight_sessions_closed} from after midnight")
            else:
                print(f"✅ No sessions needed auto-closing")
            
            return total_closed
        
    except Exception as e:
        print(f"❌ Error auto-closing sessions: {e}")
        traceback.print_exc()
        return 0

def get_summary_stats():
    """Get summary statistics"""
    try:
        with mysql_engine.connect() as conn:
            # Total sessions
            result = conn.execute(text("SELECT COUNT(*) FROM library_sessions"))
            total_sessions = result.fetchone()[0]
            
            # Active sessions
            result = conn.execute(text("SELECT COUNT(*) FROM library_sessions WHERE session_status = 'active'"))
            active_sessions = result.fetchone()[0]
            
            # Completed sessions
            result = conn.execute(text("SELECT COUNT(*) FROM library_sessions WHERE session_status = 'completed'"))
            completed_sessions = result.fetchone()[0]
            
            # Anomaly sessions
            result = conn.execute(text("SELECT COUNT(*) FROM library_sessions WHERE session_status = 'anomaly'"))
            anomaly_sessions = result.fetchone()[0]
            
            # Average duration
            result = conn.execute(text("SELECT AVG(duration_minutes) FROM library_sessions WHERE session_status IN ('completed', 'anomaly')"))
            avg_duration = result.fetchone()[0] or 0
            
            # Unique users
            result = conn.execute(text("SELECT COUNT(DISTINCT employee_code) FROM library_sessions"))
            unique_users = result.fetchone()[0]
            
            return {
                'total_sessions': total_sessions,
                'active_sessions': active_sessions,
                'completed_sessions': completed_sessions,
                'anomaly_sessions': anomaly_sessions,
                'avg_duration': avg_duration,
                'unique_users': unique_users
            }
    except Exception as e:
        print(f"❌ Error getting summary: {e}")
        return None

# ============================================================================
# Main Transfer Process
# ============================================================================

def main():
    """Main transfer process"""
    
    # Test connections
    if not test_connections():
        print("\n❌ Connection test failed. Exiting.")
        sys.exit(1)
    
    # Get date range from user
    start_date, end_date = get_date_range()
    
    print("\n" + "=" * 80)
    print("Starting Historical Data Transfer")
    print("Using EXACT logic from library_sync.py")
    print("=" * 80)
    
    try:
        # Step 1: Sync entry logs
        entries_synced = sync_entry_logs(start_date, end_date)
        
        # Step 2: Sync exit logs
        exits_synced = sync_exit_logs(start_date, end_date)
        
        # Step 3: Compute sessions (using exact SQL from library_sync.py)
        sessions_computed = compute_sessions()
        
        # Step 4: Auto-close sessions (using exact SQL from library_sync.py)
        sessions_closed = auto_close_sessions()
        
        # Step 5: Get summary statistics
        stats = get_summary_stats()
        
        # Summary
        print("\n" + "=" * 80)
        print("Transfer Summary")
        print("=" * 80)
        print(f"📅 Date Range: {start_date.date()} to {end_date.date()}")
        print(f"📥 Entry logs synced: {entries_synced}")
        print(f"📤 Exit logs synced: {exits_synced}")
        print(f"🔄 Sessions computed: {sessions_computed}")
        print(f"⏰ Sessions auto-closed: {sessions_closed}")
        
        if stats:
            print("\n" + "=" * 80)
            print("Database Statistics (All Time)")
            print("=" * 80)
            print(f"📊 Total Sessions: {stats['total_sessions']}")
            print(f"   - Active: {stats['active_sessions']}")
            print(f"   - Completed: {stats['completed_sessions']}")
            print(f"   - Anomaly: {stats['anomaly_sessions']}")
            print(f"👥 Unique Users: {stats['unique_users']}")
            print(f"⏱️  Avg Duration: {stats['avg_duration']:.1f} minutes")
        
        print("\n✅ Transfer completed successfully!")
        print("=" * 80)
        
    except KeyboardInterrupt:
        print("\n\n⚠️  Transfer interrupted by user")
        sys.exit(1)
    except Exception as e:
        print(f"\n\n❌ Transfer failed: {e}")
        traceback.print_exc()
        sys.exit(1)

if __name__ == "__main__":
    main()


