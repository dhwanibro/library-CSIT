-- Authentication Tables for Library System
-- Run this script to create the required tables for user authentication in library_db

USE library_db;

-- Create Roles table
CREATE TABLE IF NOT EXISTS `Roles` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(50) NOT NULL UNIQUE,
  `permissions` JSON,
  `description` TEXT,
  `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Create Users table (matching User model exactly)
CREATE TABLE IF NOT EXISTS `Users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `UserID` INT NOT NULL UNIQUE,
  `username` VARCHAR(255) NOT NULL,
  `email` VARCHAR(255) NOT NULL UNIQUE,
  `Department` VARCHAR(255),
  `CounterId` INT,
  `password` VARCHAR(255),
  `isActive` TINYINT(1) DEFAULT 1,
  `roleId` INT,
  `access_token` TEXT,
  `refresh_token` TEXT,
  `expiry_date` DATETIME,
  `two_fa_secret` VARCHAR(255),
  `two_fa_setup` TINYINT(1) DEFAULT 0,
  `verificationToken` VARCHAR(255),
  `tokenExpires` DATETIME,
  `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`roleId`) REFERENCES `Roles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Insert default roles
INSERT INTO `Roles` (`name`, `permissions`, `description`) VALUES
('admin', JSON_ARRAY('read', 'write', 'delete', 'manage_users', 'manage_roles', 'view_analytics'), 'Administrator with full system access'),
('user', JSON_ARRAY('read', 'view_analytics'), 'Regular user with limited access')
ON DUPLICATE KEY UPDATE `name` = `name`;

-- Create RoleSettings table (for 2FA and other role-specific settings)
CREATE TABLE IF NOT EXISTS `RoleSettings` (
  `role_id` INT NOT NULL,
  `setting_key` VARCHAR(100) NOT NULL,
  `setting_value` VARCHAR(255),
  PRIMARY KEY (`role_id`, `setting_key`),
  FOREIGN KEY (`role_id`) REFERENCES `Roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Disable 2FA for admin role (for easier login during development)
INSERT INTO `RoleSettings` (`role_id`, `setting_key`, `setting_value`) 
SELECT id, '2fa_enabled', 'false' FROM `Roles` WHERE `name` = 'admin'
ON DUPLICATE KEY UPDATE `setting_value` = 'false';

-- Disable 2FA for user role
INSERT INTO `RoleSettings` (`role_id`, `setting_key`, `setting_value`) 
SELECT id, '2fa_enabled', 'false' FROM `Roles` WHERE `name` = 'user'
ON DUPLICATE KEY UPDATE `setting_value` = 'false';

-- Display results
SELECT 'Authentication tables created successfully!' AS status;
SELECT * FROM Roles;
