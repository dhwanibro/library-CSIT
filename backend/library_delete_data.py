#!/usr/bin/env python3
"""
Library Data Deletion Script
Deletes library data from MySQL for a specific date range
"""

import sqlalchemy
from sqlalchemy import text
from datetime import datetime
from urllib.parse import quote_plus
import sys
from dotenv import load_dotenv
import os

# Load environment variables
load_dotenv()

# ============================================================================
# Configuration
# ============================================================================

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
# Database Connection
# ============================================================================

print("=" * 80)
print("Library Data Deletion Script")
print("=" * 80)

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

def test_connection():
    """Test database connection"""
    print("\nTesting database connection...")
    try:
        with mysql_engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        print("✅ MySQL connection successful")
        return True
    except Exception as e:
        print(f"❌ MySQL connection failed: {e}")
        return False

def get_date_range():
    """Get date range from user input"""
    print("\n" + "=" * 80)
    print("⚠️  WARNING: This will DELETE data permanently!")
    print("=" * 80)
    
    while True:
        try:
            start_date_str = input("\nEnter START date to DELETE FROM (YYYY-MM-DD): ").strip()
            start_date = datetime.strptime(start_date_str, '%Y-%m-%d')
            break
        except ValueError:
            print("❌ Invalid date format. Please use YYYY-MM-DD")
    
    while True:
        try:
            end_date_str = input("Enter END date to DELETE TO (YYYY-MM-DD): ").strip()
            end_date = datetime.strptime(end_date_str, '%Y-%m-%d')
            if end_date < start_date:
                print("❌ End date must be after start date")
                continue
            break
        except ValueError:
            print("❌ Invalid date format. Please use YYYY-MM-DD")
    
    # Set to end of day for end_date
    end_date = end_date.replace(hour=23, minute=59, second=59)
    
    print(f"\n⚠️  Will DELETE data from: {start_date.date()} to {end_date.date()}")
    days = (end_date - start_date).days + 1
    print(f"📊 Total days: {days}")
    
    return start_date, end_date

def get_record_counts(start_date, end_date):
    """Get count of records to be deleted"""
    try:
        with mysql_engine.connect() as conn:
            # Count sessions
            result = conn.execute(text("""
                SELECT COUNT(*) as count 
                FROM library_sessions 
                WHERE entry_time >= :start_date 
                  AND entry_time <= :end_date
            """), {'start_date': start_date, 'end_date': end_date})
            sessions_count = result.fetchone()[0]
            
            # Count entry logs
            result = conn.execute(text("""
                SELECT COUNT(*) as count 
                FROM library_entry_logs 
                WHERE log_date >= :start_date 
                  AND log_date <= :end_date
            """), {'start_date': start_date, 'end_date': end_date})
            entry_count = result.fetchone()[0]
            
            # Count exit logs
            result = conn.execute(text("""
                SELECT COUNT(*) as count 
                FROM library_exit_logs 
                WHERE log_date >= :start_date 
                  AND log_date <= :end_date
            """), {'start_date': start_date, 'end_date': end_date})
            exit_count = result.fetchone()[0]
            
            return sessions_count, entry_count, exit_count
            
    except Exception as e:
        print(f"❌ Error counting records: {e}")
        return 0, 0, 0

def delete_data(start_date, end_date):
    """Delete data for the specified date range"""
    try:
        print("\n🗑️  Deleting data...")
        
        with mysql_engine.begin() as conn:
            # Delete sessions
            result = conn.execute(text("""
                DELETE FROM library_sessions 
                WHERE entry_time >= :start_date 
                  AND entry_time <= :end_date
            """), {'start_date': start_date, 'end_date': end_date})
            sessions_deleted = result.rowcount
            print(f"   ✅ Deleted {sessions_deleted} sessions")
            
            # Delete entry logs
            result = conn.execute(text("""
                DELETE FROM library_entry_logs 
                WHERE log_date >= :start_date 
                  AND log_date <= :end_date
            """), {'start_date': start_date, 'end_date': end_date})
            entries_deleted = result.rowcount
            print(f"   ✅ Deleted {entries_deleted} entry logs")
            
            # Delete exit logs
            result = conn.execute(text("""
                DELETE FROM library_exit_logs 
                WHERE log_date >= :start_date 
                  AND log_date <= :end_date
            """), {'start_date': start_date, 'end_date': end_date})
            exits_deleted = result.rowcount
            print(f"   ✅ Deleted {exits_deleted} exit logs")
            
            print(f"\n✅ Total deletion complete!")
            return True
            
    except Exception as e:
        print(f"❌ Error deleting data: {e}")
        import traceback
        traceback.print_exc()
        return False

# ============================================================================
# Main Deletion Process
# ============================================================================

def main():
    """Main deletion process"""
    
    # Test connection
    if not test_connection():
        print("\n❌ Connection test failed. Exiting.")
        sys.exit(1)
    
    # Get date range from user
    start_date, end_date = get_date_range()
    
    # Get record counts
    sessions_count, entry_count, exit_count = get_record_counts(start_date, end_date)
    
    print("\n" + "=" * 80)
    print("Records to be DELETED:")
    print("=" * 80)
    print(f"📊 Sessions: {sessions_count}")
    print(f"📥 Entry logs: {entry_count}")
    print(f"📤 Exit logs: {exit_count}")
    print(f"📈 Total records: {sessions_count + entry_count + exit_count}")
    
    if sessions_count == 0 and entry_count == 0 and exit_count == 0:
        print("\n⚠️  No data found for the specified date range. Nothing to delete.")
        sys.exit(0)
    
    print("\n" + "=" * 80)
    print("⚠️  THIS ACTION CANNOT BE UNDONE!")
    print("=" * 80)
    
    confirm = input("\nType 'DELETE' to confirm deletion: ").strip()
    if confirm != 'DELETE':
        print("❌ Deletion cancelled")
        sys.exit(0)
    
    # Perform deletion
    print("\n" + "=" * 80)
    print("Starting Deletion")
    print("=" * 80)
    
    try:
        success = delete_data(start_date, end_date)
        
        if success:
            print("\n" + "=" * 80)
            print("Deletion Summary")
            print("=" * 80)
            print(f"📅 Date Range: {start_date.date()} to {end_date.date()}")
            print(f"✅ All data deleted successfully!")
            print("=" * 80)
        else:
            print("\n❌ Deletion failed. Check errors above.")
            sys.exit(1)
        
    except KeyboardInterrupt:
        print("\n\n⚠️  Deletion interrupted by user")
        sys.exit(1)
    except Exception as e:
        print(f"\n\n❌ Deletion failed: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)

if __name__ == "__main__":
    main()
