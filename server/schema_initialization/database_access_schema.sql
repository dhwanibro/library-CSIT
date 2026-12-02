-- Create database_access table for tracking site access counts
-- This table stores manual entry counts for database/site access per day

USE library_db;

CREATE TABLE IF NOT EXISTS database_access (
  id INT AUTO_INCREMENT PRIMARY KEY,
  access_date DATE NOT NULL UNIQUE,
  access_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_access_date (access_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Add comment to table
ALTER TABLE database_access COMMENT = 'Stores daily database/site access counts entered manually by admin/user';
