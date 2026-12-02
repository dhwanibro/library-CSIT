-- ============================================================================
-- Library Component Database Schema
-- Independent MySQL database for Library Footfall Management
-- ============================================================================

CREATE DATABASE IF NOT EXISTS library_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE library_db;

-- ============================================================================
-- Table 1: Student/Employee Master (from StudentEmpStaffLibraryMaster view)
-- ============================================================================
CREATE TABLE IF NOT EXISTS library_master (
  id INT AUTO_INCREMENT PRIMARY KEY,
  
  -- Primary Identifiers
  employee_id INT NOT NULL UNIQUE,
  student_no VARCHAR(510),
  employee_name VARCHAR(100) NOT NULL,
  employee_code VARCHAR(100) NOT NULL,
  
  -- Academic/Professional Info
  batch VARCHAR(100) NOT NULL,
  gender VARCHAR(510) NOT NULL,
  designation VARCHAR(510),
  status VARCHAR(510) NOT NULL,
  company_name VARCHAR(100) NOT NULL,
  
  -- Personal Info
  dob DATETIME,
  email VARCHAR(510),
  employee_photo LONGBLOB,
  
  -- Location Info
  rc_name VARCHAR(510),
  home_town VARCHAR(510),
  housing_block VARCHAR(510),
  
  -- Family Contact Info
  father_name VARCHAR(510),
  father_email VARCHAR(510),
  father_mobile VARCHAR(510),
  mother_name VARCHAR(510),
  mother_email VARCHAR(510),
  mother_mobile VARCHAR(510),
  blood_group VARCHAR(510),
  
  -- Metadata
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  -- Indexes
  INDEX idx_employee_id (employee_id),
  INDEX idx_employee_code (employee_code),
  INDEX idx_student_no (student_no),
  INDEX idx_batch (batch),
  INDEX idx_status (status),
  INDEX idx_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- Table 2: Library Entry Logs (from LibraryINData view)
-- ============================================================================
CREATE TABLE IF NOT EXISTS library_entry_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  
  -- Person Info
  department_name VARCHAR(100) NOT NULL,
  employee_code VARCHAR(100) NOT NULL,
  person_name VARCHAR(100) NOT NULL,
  
  -- Device Info
  device_id INT NOT NULL,
  device_name VARCHAR(510) NOT NULL,
  
  -- Entry Time
  log_date DATETIME NOT NULL,
  
  -- Metadata
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  synced_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  -- Indexes
  INDEX idx_employee_code (employee_code),
  INDEX idx_device_id (device_id),
  INDEX idx_log_date (log_date),
  INDEX idx_code_date (employee_code, log_date),
  
  -- Unique constraint to prevent duplicate entries
  UNIQUE KEY unique_entry (employee_code, log_date)
  
  -- Foreign Key (optional - if you want referential integrity)
  -- FOREIGN KEY (employee_code) REFERENCES library_master(employee_code)
  -- ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- Table 3: Library Exit Logs (from LibraryOUTData view)
-- ============================================================================
CREATE TABLE IF NOT EXISTS library_exit_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  
  -- Person Info
  department_name VARCHAR(100) NOT NULL,
  employee_code VARCHAR(100) NOT NULL,
  person_name VARCHAR(100) NOT NULL,
  
  -- Device Info
  device_id INT NOT NULL,
  device_name VARCHAR(510) NOT NULL,
  
  -- Exit Time
  log_date DATETIME NOT NULL,
  
  -- Metadata
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  synced_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  -- Indexes
  INDEX idx_employee_code (employee_code),
  INDEX idx_device_id (device_id),
  INDEX idx_log_date (log_date),
  INDEX idx_code_date (employee_code, log_date),
  
  -- Unique constraint to prevent duplicate exits
  UNIQUE KEY unique_exit (employee_code, log_date)
  
  -- Foreign Key (optional)
  -- FOREIGN KEY (employee_code) REFERENCES library_master(employee_code)
  -- ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- Table 4: Library Sessions (Computed from Entry + Exit)
-- ============================================================================
CREATE TABLE IF NOT EXISTS library_sessions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  
  -- Person Info
  employee_code VARCHAR(100) NOT NULL,
  person_name VARCHAR(100) NOT NULL,
  department_name VARCHAR(100) NOT NULL,
  
  -- Entry Info
  entry_log_id INT,
  entry_time DATETIME NOT NULL,
  entry_device_id INT NOT NULL,
  entry_device_name VARCHAR(510) NOT NULL,
  
  -- Exit Info
  exit_log_id INT,
  exit_time DATETIME,
  exit_device_id INT,
  exit_device_name VARCHAR(510),
  
  -- Computed Duration
  duration_minutes INT,
  session_status ENUM('active', 'completed', 'anomaly') DEFAULT 'active',
  
  -- Metadata
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  -- Indexes
  INDEX idx_employee_code (employee_code),
  INDEX idx_entry_time (entry_time),
  INDEX idx_exit_time (exit_time),
  INDEX idx_status (session_status),
  
  -- Unique constraint to prevent duplicate sessions
  UNIQUE KEY unique_entry_log (entry_log_id),
  
  -- Foreign Keys
  FOREIGN KEY (entry_log_id) REFERENCES library_entry_logs(id) ON DELETE SET NULL,
  FOREIGN KEY (exit_log_id) REFERENCES library_exit_logs(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- Table 5: Sync Metadata (Track synchronization status)
-- ============================================================================
CREATE TABLE IF NOT EXISTS sync_metadata (
  id INT PRIMARY KEY DEFAULT 1,
  
  last_master_sync DATETIME,
  last_entry_sync DATETIME,
  last_exit_sync DATETIME,
  
  master_last_id INT DEFAULT 0,
  entry_last_id BIGINT DEFAULT 0,
  exit_last_id BIGINT DEFAULT 0,
  
  master_record_count INT DEFAULT 0,
  entry_record_count INT DEFAULT 0,
  exit_record_count INT DEFAULT 0,
  
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  CHECK (id = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Insert initial sync metadata
INSERT INTO sync_metadata (id) VALUES (1)
ON DUPLICATE KEY UPDATE id = 1;

-- ============================================================================
-- Useful Views for Analytics
-- ============================================================================

-- View: Current Active Sessions (people currently in library)
-- Only shows entries from TODAY who haven't exited yet
CREATE OR REPLACE VIEW v_active_sessions AS
SELECT 
  s.id,
  s.employee_code,
  s.person_name,
  s.department_name,
  s.entry_time,
  s.entry_device_name,
  TIMESTAMPDIFF(MINUTE, s.entry_time, NOW()) as minutes_in_library,
  m.email,
  m.batch,
  m.gender
FROM library_sessions s
LEFT JOIN library_master m ON s.employee_code = m.employee_code
WHERE s.session_status = 'active'
  AND DATE(s.entry_time) = CURDATE()  -- Only today's entries
ORDER BY s.entry_time DESC;

-- View: Today's Footfall Summary
-- Includes active sessions with real-time duration calculation
CREATE OR REPLACE VIEW v_today_footfall AS
SELECT 
  DATE(entry_time) as visit_date,
  COUNT(DISTINCT employee_code) as unique_visitors,
  COUNT(*) as total_sessions,
  AVG(
    CASE 
      WHEN session_status = 'active' THEN TIMESTAMPDIFF(MINUTE, entry_time, NOW())
      ELSE duration_minutes
    END
  ) as avg_duration_minutes,
  MAX(
    CASE 
      WHEN session_status = 'active' THEN TIMESTAMPDIFF(MINUTE, entry_time, NOW())
      ELSE duration_minutes
    END
  ) as max_duration_minutes,
  SUM(CASE WHEN session_status = 'active' THEN 1 ELSE 0 END) as currently_active
FROM library_sessions
WHERE DATE(entry_time) = CURDATE()
GROUP BY DATE(entry_time);

-- View: Department-wise Footfall
-- Includes active sessions with real-time duration calculation
CREATE OR REPLACE VIEW v_department_footfall AS
SELECT 
  department_name,
  COUNT(DISTINCT employee_code) as unique_visitors,
  COUNT(*) as total_visits,
  AVG(
    CASE 
      WHEN session_status = 'active' THEN TIMESTAMPDIFF(MINUTE, entry_time, NOW())
      ELSE duration_minutes
    END
  ) as avg_duration_minutes
FROM library_sessions
WHERE DATE(entry_time) = CURDATE()
GROUP BY department_name
ORDER BY total_visits DESC;

-- ============================================================================
-- Grant Permissions (adjust as needed)
-- ============================================================================
-- GRANT ALL PRIVILEGES ON library_db.* TO 'library_user'@'localhost' IDENTIFIED BY 'library_password';
-- FLUSH PRIVILEGES;

-- ============================================================================
-- Sample Query to Test
-- ============================================================================
-- SELECT * FROM library_master LIMIT 5;
-- SELECT * FROM library_entry_logs WHERE DATE(log_date) = CURDATE() LIMIT 10;
-- SELECT * FROM v_active_sessions;
-- SELECT * FROM v_today_footfall;
