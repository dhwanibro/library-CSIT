/**
 * Initialize Database with Default Admin Account
 * 
 * This script creates:
 * 1. Default roles (admin and user)
 * 2. Default admin account
 * 
 * Usage: node scripts/init-admin.js
 */

require('dotenv').config();
const sequelize = require('../config/database');
const { User, Role } = require('../models');
const bcrypt = require('bcrypt');

// Default admin credentials from environment variables
const DEFAULT_ADMIN = {
  username: process.env.ADMIN_USERNAME || 'admin',
  email: process.env.ADMIN_EMAIL || 'admin@example.com',
  password: process.env.ADMIN_PASSWORD || 'admin@123' // Change this after first login!
};

async function initializeDatabase() {
  try {
    console.log('🚀 Starting database initialization...\n');

    // Test database connection
    await sequelize.authenticate();
    console.log('✅ Database connection established\n');

    // Check if admin role exists
    let adminRole = await Role.findOne({ where: { name: 'admin' } });
    
    if (!adminRole) {
      console.log('📋 Creating admin role...');
      adminRole = await Role.create({
        name: 'admin',
        permissions: JSON.stringify(['read', 'write', 'delete', 'manage_users', 'manage_roles', 'view_analytics']),
        description: 'Administrator with full system access'
      });
      console.log('✅ Admin role created\n');
    } else {
      console.log('✅ Admin role already exists\n');
    }

    // Check if user role exists
    let userRole = await Role.findOne({ where: { name: 'user' } });
    
    if (!userRole) {
      console.log('📋 Creating user role...');
      userRole = await Role.create({
        name: 'user',
        permissions: JSON.stringify(['read', 'view_analytics']),
        description: 'Regular user with limited access'
      });
      console.log('✅ User role created\n');
    } else {
      console.log('✅ User role already exists\n');
    }

    // Check if admin account exists
    const existingAdmin = await User.findOne({ 
      where: { email: DEFAULT_ADMIN.email } 
    });

    if (existingAdmin) {
      console.log('⚠️  Admin account already exists!');
      console.log(`   Email: ${DEFAULT_ADMIN.email}`);
      console.log('   If you forgot the password, delete the user and run this script again.\n');
    } else {
      console.log('📋 Creating default admin account...');
      
      const admin = await User.create({
        UserID: 1, // Required field
        username: DEFAULT_ADMIN.username,
        email: DEFAULT_ADMIN.email,
        password: DEFAULT_ADMIN.password, // Will be hashed by the beforeCreate hook
        roleId: adminRole.id,
        isActive: true
      });

      console.log('✅ Admin account created successfully!\n');
      console.log('═══════════════════════════════════════');
      console.log('   DEFAULT ADMIN CREDENTIALS');
      console.log('═══════════════════════════════════════');
      console.log(`   Email:    ${DEFAULT_ADMIN.email}`);
      console.log(`   Password: ${DEFAULT_ADMIN.password}`);
      console.log('═══════════════════════════════════════');
      console.log('⚠️  IMPORTANT: Change this password after first login!\n');
    }

    console.log('🎉 Database initialization complete!\n');
    
  } catch (error) {
    console.error('❌ Error initializing database:', error);
    process.exit(1);
  } finally {
    await sequelize.close();
    process.exit(0);
  }
}

// Run the initialization
initializeDatabase();
