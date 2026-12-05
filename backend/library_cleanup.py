#!/usr/bin/env python3
"""
Library Database Cleanup Script
================================
Cleans up old library data to free up space
Options:
  1. Delete all data (complete cleanup)
  2. Keep last N days only
  3. Delete data older than specific date
"""

import mysql.connector
from datetime import datetime, timedelta
import sys
from dotenv import load_dotenv
import os

# Load environment variables
load_dotenv()

# ============================================================================
# Configuration - Reads from .env file
# ============================================================================
MYSQL_CONFIG = {
    'host': os.getenv('DB_HOST'),
    'port': int(os.getenv('DB_PORT')),
    'database': os.getenv('DB_NAME'),
    'user': os.getenv('DB_USER'),
    'password': os.getenv('DB_PASSWORD'),
    'charset': 'utf8mb4'
}

# ============================================================================
# Cleanup Functions
# ============================================================================

def get_connection():
    """Create MySQL connection"""
    try:
        conn = mysql.connector.connect(**MYSQL_CONFIG)
        return conn
    except Exception as e:
        print(f"❌ Cannot connect to MySQL: {e}")
        sys.exit(1)

def show_current_stats():
    """Show current database statistics"""
    conn = get_connection()
    cursor = conn.cursor()
    
    print("\n" + "="*80)
    print("Current Database Statistics")
    print("="*80)
    
    tables = [
        ('library_master', 'Master records'),
        ('library_entry_logs', 'Entry logs'),
        ('library_exit_logs', 'Exit logs'),
        ('library_sessions', 'Sessions')
    ]
    
    for table, description in tables:
        cursor.execute(f"SELECT COUNT(*) FROM {table}")
        count = cursor.fetchone()[0]
        print(f"{description:30} : {count:>10,} records")
    
    # Show date ranges
    cursor.execute("SELECT MIN(log_date), MAX(log_date) FROM library_entry_logs")
    result = cursor.fetchone()
    if result[0]:
        print(f"\nEntry logs date range: {result[0]} to {result[1]}")
    
    cursor.execute("SELECT MIN(log_date), MAX(log_date) FROM library_exit_logs")
    result = cursor.fetchone()
    if result[0]:
        print(f"Exit logs date range : {result[0]} to {result[1]}")
    
    print("="*80 + "\n")
    
    cursor.close()
    conn.close()

def delete_all_data():
    """Delete ALL data from library tables (complete cleanup)"""
    print("\n⚠️  WARNING: This will DELETE ALL library data!")
    print("This includes:")
    print("  - All entry logs")
    print("  - All exit logs")
    print("  - All sessions")
    print("  - Sync metadata will be reset")
    print("\nMaster data (library_master) will be kept.\n")
    
    confirm = input("Type 'DELETE ALL' to confirm: ")
    if confirm != 'DELETE ALL':
        print("❌ Cancelled - no data deleted")
        return
    
    conn = get_connection()
    cursor = conn.cursor()
    
    try:
        print("\n🗑️  Deleting data...")
        
        # Delete in order (sessions first due to foreign keys)
        cursor.execute("DELETE FROM library_sessions")
        sessions_deleted = cursor.rowcount
        print(f"   ✅ Deleted {sessions_deleted:,} sessions")
        
        cursor.execute("DELETE FROM library_exit_logs")
        exits_deleted = cursor.rowcount
        print(f"   ✅ Deleted {exits_deleted:,} exit logs")
        
        cursor.execute("DELETE FROM library_entry_logs")
        entries_deleted = cursor.rowcount
        print(f"   ✅ Deleted {entries_deleted:,} entry logs")
        
        # Reset sync metadata
        cursor.execute("""
            UPDATE sync_metadata SET 
                last_entry_sync = NULL,
                last_exit_sync = NULL,
                entry_last_id = 0,
                exit_last_id = 0,
                entry_record_count = 0,
                exit_record_count = 0
        """)
        print(f"   ✅ Reset sync metadata")
        
        # Reset AUTO_INCREMENT
        cursor.execute("ALTER TABLE library_sessions AUTO_INCREMENT = 1")
        cursor.execute("ALTER TABLE library_entry_logs AUTO_INCREMENT = 1")
        cursor.execute("ALTER TABLE library_exit_logs AUTO_INCREMENT = 1")
        
        conn.commit()
        
        print("\n✅ Complete cleanup finished!")
        print(f"   Total deleted: {entries_deleted + exits_deleted + sessions_deleted:,} records")
        
    except Exception as e:
        conn.rollback()
        print(f"\n❌ Error during cleanup: {e}")
    finally:
        cursor.close()
        conn.close()

def delete_older_than_days(days):
    """Delete data older than N days"""
    cutoff_date = datetime.now() - timedelta(days=days)
    
    print(f"\n🗑️  Deleting data older than {days} days (before {cutoff_date.strftime('%Y-%m-%d')})")
    confirm = input(f"Type 'YES' to confirm: ")
    if confirm != 'YES':
        print("❌ Cancelled")
        return
    
    conn = get_connection()
    cursor = conn.cursor()
    
    try:
        # Delete old sessions
        cursor.execute(f"DELETE FROM library_sessions WHERE entry_time < %s", (cutoff_date,))
        sessions_deleted = cursor.rowcount
        print(f"   ✅ Deleted {sessions_deleted:,} old sessions")
        
        # Delete old exit logs
        cursor.execute(f"DELETE FROM library_exit_logs WHERE log_date < %s", (cutoff_date,))
        exits_deleted = cursor.rowcount
        print(f"   ✅ Deleted {exits_deleted:,} old exit logs")
        
        # Delete old entry logs
        cursor.execute(f"DELETE FROM library_entry_logs WHERE log_date < %s", (cutoff_date,))
        entries_deleted = cursor.rowcount
        print(f"   ✅ Deleted {entries_deleted:,} old entry logs")
        
        conn.commit()
        
        print(f"\n✅ Cleanup complete! Deleted {entries_deleted + exits_deleted + sessions_deleted:,} records")
        print(f"   Data from last {days} days has been preserved")
        
    except Exception as e:
        conn.rollback()
        print(f"\n❌ Error during cleanup: {e}")
    finally:
        cursor.close()
        conn.close()

def keep_last_n_days(days):
    """Keep only last N days, delete everything else"""
    cutoff_date = datetime.now() - timedelta(days=days)
    
    conn = get_connection()
    cursor = conn.cursor()
    
    # Count what will be deleted
    cursor.execute("SELECT COUNT(*) FROM library_entry_logs WHERE log_date < %s", (cutoff_date,))
    entries_to_delete = cursor.fetchone()[0]
    
    cursor.execute("SELECT COUNT(*) FROM library_exit_logs WHERE log_date < %s", (cutoff_date,))
    exits_to_delete = cursor.fetchone()[0]
    
    cursor.execute("SELECT COUNT(*) FROM library_sessions WHERE entry_time < %s", (cutoff_date,))
    sessions_to_delete = cursor.fetchone()[0]
    
    cursor.close()
    conn.close()
    
    print(f"\n🗑️  Keep only last {days} days (delete data before {cutoff_date.strftime('%Y-%m-%d')})")
    print(f"   Will delete:")
    print(f"     - {entries_to_delete:,} entry logs")
    print(f"     - {exits_to_delete:,} exit logs")
    print(f"     - {sessions_to_delete:,} sessions")
    
    if entries_to_delete == 0 and exits_to_delete == 0:
        print(f"\n✅ No old data to delete. All data is within last {days} days.")
        return
    
    confirm = input(f"\nType 'DELETE' to confirm: ")
    if confirm != 'DELETE':
        print("❌ Cancelled")
        return
    
    delete_older_than_days(days)

def optimize_tables():
    """Optimize tables after cleanup to reclaim space"""
    print("\n🔧 Optimizing tables to reclaim disk space...")
    
    conn = get_connection()
    cursor = conn.cursor()
    
    tables = ['library_entry_logs', 'library_exit_logs', 'library_sessions']
    
    for table in tables:
        print(f"   Optimizing {table}...", end='')
        cursor.execute(f"OPTIMIZE TABLE {table}")
        print(" ✅")
    
    cursor.close()
    conn.close()
    
    print("✅ Optimization complete!")

# ============================================================================
# Main Menu
# ============================================================================

def show_menu():
    """Show interactive menu"""
    print("\n" + "="*80)
    print("Library Database Cleanup Tool")
    print("="*80)
    print("\nOptions:")
    print("  1. Show current database statistics")
    print("  2. Delete ALL data (complete cleanup)")
    print("  3. Keep last 7 days only")
    print("  4. Keep last 30 days only")
    print("  5. Keep last 90 days only")
    print("  6. Custom - Delete older than N days")
    print("  7. Optimize tables (reclaim disk space)")
    print("  0. Exit")
    print("="*80)

def main():
    """Main function"""
    while True:
        show_menu()
        choice = input("\nEnter your choice (0-7): ").strip()
        
        if choice == '0':
            print("\n👋 Goodbye!")
            break
        elif choice == '1':
            show_current_stats()
        elif choice == '2':
            delete_all_data()
            show_current_stats()
        elif choice == '3':
            keep_last_n_days(7)
            show_current_stats()
        elif choice == '4':
            keep_last_n_days(30)
            show_current_stats()
        elif choice == '5':
            keep_last_n_days(90)
            show_current_stats()
        elif choice == '6':
            try:
                days = int(input("Delete data older than how many days? "))
                if days < 1:
                    print("❌ Days must be positive")
                    continue
                delete_older_than_days(days)
                show_current_stats()
            except ValueError:
                print("❌ Invalid number")
        elif choice == '7':
            optimize_tables()
        else:
            print("❌ Invalid choice")
        
        input("\nPress Enter to continue...")

if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        print("\n\n👋 Cleanup cancelled by user")
        sys.exit(0)
