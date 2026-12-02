#!/usr/bin/env python3
"""
Library Database Synchronization Script
========================================
Syncs data from MSSQL (ESSL) to MySQL (library_db) every 10 seconds
Handles three views:
  1. StudentEmpStaffLibraryMaster -> library_master
  2. LibraryINData -> library_entry_logs
  3. LibraryOUTData -> library_exit_logs
"""

import pandas as pd
import sqlalchemy
from sqlalchemy import text
import schedule
import time
from datetime import datetime
import signal
import sys
import traceback
from urllib.parse import quote_plus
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

# Sync Settings
SYNC_INTERVAL_SECONDS = 10
BATCH_SIZE = 1000

# ============================================================================
# Database Connections
# ============================================================================

# MSSQL connection string
mssql_url = (
    f"mssql+pyodbc://{MSSQL_CONFIG['user']}:{MSSQL_CONFIG['password']}"
    f"@{MSSQL_CONFIG['host']}:{MSSQL_CONFIG['port']}/{MSSQL_CONFIG['database']}"
    f"?driver={MSSQL_CONFIG['driver'].replace(' ', '+')}&TrustServerCertificate=yes"
)
mssql_engine = sqlalchemy.create_engine(mssql_url)

# MySQL connection string
mysql_url = (
    f"mysql+mysqlconnector://{MYSQL_CONFIG['user']}:{quote_plus(MYSQL_CONFIG['password'])}"
    f"@{MYSQL_CONFIG['host']}:{MYSQL_CONFIG['port']}/{MYSQL_CONFIG['database']}"
    f"?charset={MYSQL_CONFIG['charset']}"
)

mysql_engine = sqlalchemy.create_engine(mysql_url, pool_pre_ping=True)

# ============================================================================
# Graceful Shutdown Handler
# ============================================================================

running = True

def signal_handler(signum, frame):
    global running
    running = False
    print(f"\n[{datetime.now().isoformat()}] Received signal {signum}, shutting down gracefully...")

signal.signal(signal.SIGINT, signal_handler)
signal.signal(signal.SIGTERM, signal_handler)

# ============================================================================
# Helper Functions
# ============================================================================

def clean_value(val):
    """Handle NULL and timestamp values"""
    if pd.isna(val):
        return None
    if isinstance(val, pd.Timestamp):
        return val.to_pydatetime()
    return val

def get_sync_metadata():
    """Get last sync timestamps and IDs from MySQL"""
    try:
        with mysql_engine.connect() as conn:
            result = conn.execute(text("SELECT * FROM sync_metadata WHERE id = 1"))
            row = result.fetchone()
            if row:
                return {
                    'last_master_sync': row[1],
                    'last_entry_sync': row[2],
                    'last_exit_sync': row[3],
                    'master_last_id': row[4],
                    'entry_last_id': row[5],
                    'exit_last_id': row[6]
                }
    except Exception as e:
        print(f"Warning: Could not read sync metadata: {e}")
    
    return {
        'last_master_sync': None,
        'last_entry_sync': None,
        'last_exit_sync': None,
        'master_last_id': 0,
        'entry_last_id': 0,
        'exit_last_id': 0
    }

def update_sync_metadata(table_type, count):
    """Update sync metadata after successful sync"""
    try:
        with mysql_engine.begin() as conn:
            now = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
            
            if table_type == 'master':
                conn.execute(text(f"""
                    UPDATE sync_metadata 
                    SET last_master_sync = '{now}', 
                        master_record_count = {count},
                        updated_at = '{now}'
                    WHERE id = 1
                """))
            elif table_type == 'entry':
                conn.execute(text(f"""
                    UPDATE sync_metadata 
                    SET last_entry_sync = '{now}', 
                        entry_record_count = {count},
                        updated_at = '{now}'
                    WHERE id = 1
                """))
            elif table_type == 'exit':
                conn.execute(text(f"""
                    UPDATE sync_metadata 
                    SET last_exit_sync = '{now}', 
                        exit_record_count = {count},
                        updated_at = '{now}'
                    WHERE id = 1
                """))
    except Exception as e:
        print(f"Warning: Could not update sync metadata: {e}")

# ============================================================================
# Sync Functions
# ============================================================================

def sync_library_master():
    """Sync StudentEmpStaffLibraryMaster view to library_master table"""
    try:
        print(f"[{datetime.now().isoformat()}] Syncing library master data...")
        
        # Fetch from MSSQL
        query = """
        SELECT 
            EmployeeId,
            [Student No.] AS StudentNo,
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
            [RC Name] AS RCName,
            [Home Town] AS HomeTown,
            [Housing Block] AS HousingBlock,
            FatherName,
            [Father Email ID] AS FatherEmail,
            [Father Mobile No.] AS FatherMobile,
            MotherName,
            [Mother Email ID] AS MotherEmail,
            [Mother Mobile No.] AS MotherMobile,
            BLOODGROUP
        FROM StudentEmpStaffLibraryMaster
        """
        
        df = pd.read_sql_query(query, mssql_engine)
        print(f"[{datetime.now().isoformat()}] Fetched {len(df)} records from StudentEmpStaffLibraryMaster")
        
        if df.empty:
            print(f"[{datetime.now().isoformat()}] No data to sync for library_master")
            return
        
        # Prepare records
        records = []
        for _, row in df.iterrows():
            records.append({
                'employee_id': int(row['EmployeeId']),
                'student_no': clean_value(row['StudentNo']),
                'employee_name': row['EmployeeName'],
                'employee_code': row['EmployeeCode'],
                'batch': row['Batch'],
                'gender': row['Gender'],
                'designation': clean_value(row['Designation']),
                'status': row['Status'],
                'company_name': row['CompanyFName'],
                'dob': clean_value(row['DOB']),
                'email': clean_value(row['Email']),
                'employee_photo': clean_value(row['EmployeePhoto']),
                'rc_name': clean_value(row['RCName']),
                'home_town': clean_value(row['HomeTown']),
                'housing_block': clean_value(row['HousingBlock']),
                'father_name': clean_value(row['FatherName']),
                'father_email': clean_value(row['FatherEmail']),
                'father_mobile': clean_value(row['FatherMobile']),
                'mother_name': clean_value(row['MotherName']),
                'mother_email': clean_value(row['MotherEmail']),
                'mother_mobile': clean_value(row['MotherMobile']),
                'blood_group': clean_value(row['BLOODGROUP'])
            })
        
        # Upsert to MySQL
        sql = text("""
        INSERT INTO library_master (
            employee_id, student_no, employee_name, employee_code, batch, gender,
            designation, status, company_name, dob, email, employee_photo,
            rc_name, home_town, housing_block,
            father_name, father_email, father_mobile,
            mother_name, mother_email, mother_mobile, blood_group
        ) VALUES (
            :employee_id, :student_no, :employee_name, :employee_code, :batch, :gender,
            :designation, :status, :company_name, :dob, :email, :employee_photo,
            :rc_name, :home_town, :housing_block,
            :father_name, :father_email, :father_mobile,
            :mother_name, :mother_email, :mother_mobile, :blood_group
        )
        ON DUPLICATE KEY UPDATE
            student_no = VALUES(student_no),
            employee_name = VALUES(employee_name),
            batch = VALUES(batch),
            gender = VALUES(gender),
            designation = VALUES(designation),
            status = VALUES(status),
            company_name = VALUES(company_name),
            dob = VALUES(dob),
            email = VALUES(email),
            rc_name = VALUES(rc_name),
            home_town = VALUES(home_town),
            housing_block = VALUES(housing_block),
            father_name = VALUES(father_name),
            father_email = VALUES(father_email),
            father_mobile = VALUES(father_mobile),
            mother_name = VALUES(mother_name),
            mother_email = VALUES(mother_email),
            mother_mobile = VALUES(mother_mobile),
            blood_group = VALUES(blood_group),
            updated_at = CURRENT_TIMESTAMP
        """)
        
        with mysql_engine.begin() as conn:
            for i in range(0, len(records), BATCH_SIZE):
                batch = records[i:i + BATCH_SIZE]
                conn.execute(sql, batch)
        
        print(f"[{datetime.now().isoformat()}] ✅ Synced {len(records)} records to library_master")
        update_sync_metadata('master', len(records))
        return True
        
    except Exception as e:
        print(f"[{datetime.now().isoformat()}] ❌ Error syncing library_master: {e}")
        traceback.print_exc()
        return False

def sync_library_entry_logs():
    """Sync LibraryINData view to library_entry_logs table"""
    try:
        print(f"[{datetime.now().isoformat()}] Syncing library entry logs...")
        
        # Fetch from MSSQL (only recent entries to avoid duplicates)
        query = """
        SELECT 
            DepartmentFName,
            Code,
            Name,
            DeviceId,
            DeviceFName,
            LogDate
        FROM LibraryINData
        WHERE LogDate >= DATEADD(HOUR, -24, GETDATE())
        ORDER BY LogDate DESC
        """
        
        df = pd.read_sql_query(query, mssql_engine)
        print(f"[{datetime.now().isoformat()}] Fetched {len(df)} entry records from LibraryINData")
        
        if df.empty:
            print(f"[{datetime.now().isoformat()}] No new entry logs to sync")
            return
        
        # Prepare records
        records = []
        for _, row in df.iterrows():
            records.append({
                'department_name': row['DepartmentFName'],
                'employee_code': row['Code'],
                'person_name': row['Name'],
                'device_id': int(row['DeviceId']),
                'device_name': row['DeviceFName'],
                'log_date': clean_value(row['LogDate'])
            })
        
        # Insert to MySQL (ignore duplicates based on same employee_code + log_date)
        # Use INSERT IGNORE to skip duplicate rows safely without triggering
        # ON DUPLICATE KEY UPDATE side-effects on auto-increment columns.
        sql = text("""
        INSERT IGNORE INTO library_entry_logs (
            department_name, employee_code, person_name, device_id, device_name, log_date
        ) VALUES (
            :department_name, :employee_code, :person_name, :device_id, :device_name, :log_date
        )
        """)
        
        inserted_count = 0
        with mysql_engine.begin() as conn:
            for i in range(0, len(records), BATCH_SIZE):
                batch = records[i:i + BATCH_SIZE]
                result = conn.execute(sql, batch)
                inserted_count += result.rowcount
        
        print(f"[{datetime.now().isoformat()}] ✅ Inserted {inserted_count} new entry logs")
        update_sync_metadata('entry', inserted_count)
        return True
        
    except Exception as e:
        print(f"[{datetime.now().isoformat()}] ❌ Error syncing entry logs: {e}")
        traceback.print_exc()
        return False

def sync_library_exit_logs():
    """Sync LibraryOUTData view to library_exit_logs table"""
    try:
        print(f"[{datetime.now().isoformat()}] Syncing library exit logs...")
        
        # Fetch from MSSQL (only recent exits)
        query = """
        SELECT 
            DepartmentFName,
            Code,
            Name,
            DeviceId,
            DeviceFName,
            LogDate
        FROM LibraryOUTData
        WHERE LogDate >= DATEADD(HOUR, -24, GETDATE())
        ORDER BY LogDate DESC
        """
        
        df = pd.read_sql_query(query, mssql_engine)
        print(f"[{datetime.now().isoformat()}] Fetched {len(df)} exit records from LibraryOUTData")
        
        if df.empty:
            print(f"[{datetime.now().isoformat()}] No new exit logs to sync")
            return
        
        # Prepare records
        records = []
        for _, row in df.iterrows():
            records.append({
                'department_name': row['DepartmentFName'],
                'employee_code': row['Code'],
                'person_name': row['Name'],
                'device_id': int(row['DeviceId']),
                'device_name': row['DeviceFName'],
                'log_date': clean_value(row['LogDate'])
            })
        
        # Insert to MySQL
        # Use INSERT IGNORE for exit logs as well to avoid updating auto-increment
        sql = text("""
        INSERT IGNORE INTO library_exit_logs (
            department_name, employee_code, person_name, device_id, device_name, log_date
        ) VALUES (
            :department_name, :employee_code, :person_name, :device_id, :device_name, :log_date
        )
        """)
        
        inserted_count = 0
        with mysql_engine.begin() as conn:
            for i in range(0, len(records), BATCH_SIZE):
                batch = records[i:i + BATCH_SIZE]
                result = conn.execute(sql, batch)
                inserted_count += result.rowcount
        
        print(f"[{datetime.now().isoformat()}] ✅ Inserted {inserted_count} new exit logs")
        update_sync_metadata('exit', inserted_count)
        return True
        
    except Exception as e:
        print(f"[{datetime.now().isoformat()}] ❌ Error syncing exit logs: {e}")
        traceback.print_exc()
        return False

def compute_sessions():
    """Compute library sessions from entry and exit logs
    
    Special handling for multiple entries:
    - If person enters again while having an active session, auto-close the previous session
    - Treat the new entry as an exit from previous + new entry (session restart)
    """
    try:
        print(f"[{datetime.now().isoformat()}] Computing library sessions...")
        
        with mysql_engine.begin() as conn:
            # Step 0: Auto-close previous active sessions when new entry exists
            # If someone enters again, close their old session at the new entry time
            result = conn.execute(text("""
                UPDATE library_sessions s1
                INNER JOIN library_entry_logs e2
                    ON s1.employee_code = e2.employee_code
                    AND e2.log_date > s1.entry_time
                    AND e2.log_date <= CASE 
                        WHEN HOUR(s1.entry_time) >= 0 AND HOUR(s1.entry_time) < 2 
                        THEN DATE(s1.entry_time) + INTERVAL 2 HOUR
                        ELSE DATE_ADD(DATE(s1.entry_time), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                    END
                SET 
                    s1.exit_time = e2.log_date,
                    s1.duration_minutes = TIMESTAMPDIFF(MINUTE, s1.entry_time, e2.log_date),
                    s1.session_status = 'completed',
                    s1.updated_at = CURRENT_TIMESTAMP
                WHERE s1.session_status = 'active'
                  AND s1.exit_log_id IS NULL
                  AND NOT EXISTS (
                      SELECT 1 FROM library_exit_logs x
                      WHERE x.employee_code = s1.employee_code
                        AND x.log_date > s1.entry_time
                        AND x.log_date < e2.log_date
                  )
            """))
            
            auto_closed_reentry = result.rowcount
            if auto_closed_reentry > 0:
                print(f"[{datetime.now().isoformat()}] ⚠️  Auto-closed {auto_closed_reentry} sessions (re-entry detected)")
            
            # Step 1: Insert new sessions for entries that don't have sessions yet
            # Uses subquery to find the CLOSEST exit after each entry
            # CRITICAL: For each entry, check if a LATER entry exists for same person.
            # If yes, AND it's before 2 AM, use that later entry time as the exit time (session closed by re-entry)
            # If next entry is after 2 AM, ignore it (session will be closed at 2 AM by auto-close)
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
            
            # Step 2: Update existing active sessions with exit data if exit now exists
            # Also finds the CLOSEST exit for each active session
            result = conn.execute(text("""
                UPDATE library_sessions s
                INNER JOIN (
                    SELECT 
                        s.id as session_id,
                        x.id as exit_id,
                        x.log_date as exit_date,
                        x.device_id as exit_dev_id,
                        x.device_name as exit_dev_name,
                        TIMESTAMPDIFF(MINUTE, s.entry_time, x.log_date) as duration
                    FROM library_sessions s
                    INNER JOIN library_exit_logs x 
                        ON s.employee_code = x.employee_code
                        AND x.log_date > s.entry_time
                        AND x.log_date <= CASE 
                            WHEN HOUR(s.entry_time) >= 0 AND HOUR(s.entry_time) < 2 
                            THEN DATE(s.entry_time) + INTERVAL 2 HOUR
                            ELSE DATE_ADD(DATE(s.entry_time), INTERVAL 1 DAY) + INTERVAL 2 HOUR
                        END
                    WHERE s.session_status = 'active'
                      AND s.exit_log_id IS NULL
                    GROUP BY s.id, x.id
                    HAVING x.log_date = MIN(x.log_date)
                ) matched ON s.id = matched.session_id
                SET 
                    s.exit_log_id = matched.exit_id,
                    s.exit_time = matched.exit_date,
                    s.exit_device_id = matched.exit_dev_id,
                    s.exit_device_name = matched.exit_dev_name,
                    s.duration_minutes = matched.duration,
                    s.session_status = 'completed',
                    s.updated_at = CURRENT_TIMESTAMP
            """))
            
            updated_sessions = result.rowcount
            
            if new_sessions > 0 or updated_sessions > 0:
                print(f"[{datetime.now().isoformat()}] ✅ Sessions: {new_sessions} new, {updated_sessions} updated")
            else:
                print(f"[{datetime.now().isoformat()}] ✅ No session changes")
        
        return True
        
    except Exception as e:
        print(f"[{datetime.now().isoformat()}] ❌ Error computing sessions: {e}")
        traceback.print_exc()
        return False

def auto_close_library_sessions():
    """Auto-close sessions at library closing time (2 AM)
    
    Library hours: 6 AM - 2 AM next day
    
    Rules:
    1. Any active session from previous days → Close at 2 AM of entry date
    2. Any active session entered after 12 AM today → Close at 2 AM today
    """
    try:
        print(f"[{datetime.now().isoformat()}] Checking for sessions to auto-close...")
        
        with mysql_engine.begin() as conn:
            # Close sessions from previous days (forgot to exit)
            # Set exit time to 2 AM of the next day after entry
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
            
            # Close sessions entered after midnight (00:00 - 02:00) today or yesterday
            # These should close at 2 AM of the same day they were entered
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
                print(f"[{datetime.now().isoformat()}] ⚠️  Auto-closed {total_closed} sessions at library closing time")
                if old_sessions_closed > 0:
                    print(f"[{datetime.now().isoformat()}]    - {old_sessions_closed} from previous days")
                if midnight_sessions_closed > 0:
                    print(f"[{datetime.now().isoformat()}]    - {midnight_sessions_closed} from after midnight")
            else:
                print(f"[{datetime.now().isoformat()}] ✅ No sessions to auto-close")
        
        return True
        
    except Exception as e:
        print(f"[{datetime.now().isoformat()}] ❌ Error auto-closing sessions: {e}")
        traceback.print_exc()
        return False

# ============================================================================
# Main Sync Function
# ============================================================================

def sync_all():
    """Run all sync operations"""
    print(f"\n{'='*80}")
    print(f"[{datetime.now().isoformat()}] Starting sync cycle...")
    print(f"{'='*80}")
    
    try:
        # Sync in sequence
        sync_library_master()
        time.sleep(1)
        
        sync_library_entry_logs()
        time.sleep(1)
        
        sync_library_exit_logs()
        time.sleep(1)
        
        compute_sessions()
        time.sleep(1)
        
        auto_close_library_sessions()
        
        print(f"[{datetime.now().isoformat()}] ✅ Sync cycle completed successfully")
        
    except Exception as e:
        print(f"[{datetime.now().isoformat()}] ❌ Error in sync cycle: {e}")
        traceback.print_exc()

# ============================================================================
# Test Connection Function
# ============================================================================

def test_connections():
    """Test database connections"""
    print("Testing database connections...")
    
    # Test MSSQL
    try:
        with mssql_engine.connect() as conn:
            result = conn.execute(text("SELECT @@VERSION"))
            print("✅ MSSQL connection successful")
    except Exception as e:
        print(f"❌ MSSQL connection failed: {e}")
        return False
    
    # Test MySQL
    try:
        with mysql_engine.connect() as conn:
            result = conn.execute(text("SELECT VERSION()"))
            print("✅ MySQL connection successful")
    except Exception as e:
        print(f"❌ MySQL connection failed: {e}")
        return False
    
    return True

# ============================================================================
# Main Entry Point
# ============================================================================

if __name__ == "__main__":
    print("""
    ============================================================================
    Library Database Sync Server
    ============================================================================
    Syncing from MSSQL (ESSL) to MySQL (library_db)
    Interval: Every {} seconds
    
    Press Ctrl+C to stop
    ============================================================================
    """.format(SYNC_INTERVAL_SECONDS))
    
    # Test connections first
    if not test_connections():
        print("Connection test failed. Please check your database configurations.")
        sys.exit(1)
    
    # Run initial sync
    print("\nRunning initial sync...")
    sync_all()
    
    # Schedule periodic sync
    schedule.every(SYNC_INTERVAL_SECONDS).seconds.do(sync_all)
    
    # Main loop
    print(f"\nScheduled sync every {SYNC_INTERVAL_SECONDS} seconds. Running...")
    while running:
        schedule.run_pending()
        time.sleep(1)
    
    # Cleanup
    print("\nShutting down...")
    mssql_engine.dispose()
    mysql_engine.dispose()
    print("Shutdown complete.")
