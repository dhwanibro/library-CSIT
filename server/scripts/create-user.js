/**
 * Create New User Account
 * 
 * Interactive script to create admin or regular user accounts
 * 
 * Usage: node scripts/create-user.js
 */

require('dotenv').config();
const sequelize = require('../config/database');
const { User, Role } = require('../models');
const { fn, col } = require('sequelize');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function question(query) {
  return new Promise(resolve => rl.question(query, resolve));
}

async function createUser() {
  try {
    console.log('\n═══════════════════════════════════════');
    console.log('   CREATE NEW USER ACCOUNT');
    console.log('═══════════════════════════════════════\n');

    // Get user details
    const username = await question('Enter username: ');
    const email = await question('Enter email: ');
    const password = await question('Enter password: ');
    
    console.log('\nAvailable roles:');
    console.log('1. admin - Full system access');
    console.log('2. user - Limited access');
    
    const roleChoice = await question('\nSelect role (1 or 2): ');
    
    // Validate inputs
    if (!username || !email || !password) {
      console.error('❌ All fields are required!');
      process.exit(1);
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      console.error('❌ Invalid email format!');
      process.exit(1);
    }

    if (password.length < 8) {
      console.error('❌ Password must be at least 8 characters long!');
      process.exit(1);
    }

    // Determine role
    const roleName = roleChoice === '1' ? 'admin' : 'user';
    
    // Connect to database
    await sequelize.authenticate();
    console.log('\n✅ Connected to database');

    // Check if email already exists
    const existingUser = await User.findOne({ where: { email } });
    if (existingUser) {
      console.error(`❌ User with email ${email} already exists!`);
      process.exit(1);
    }

    // Get role
    const role = await Role.findOne({ where: { name: roleName } });
    if (!role) {
      console.error(`❌ Role '${roleName}' not found! Run init-admin.js first.`);
      process.exit(1);
    }

    // UserID is NOT NULL + UNIQUE in the Users table, so it must be assigned explicitly
    const maxUserIdResult = await User.findOne({
      attributes: [[fn('MAX', col('UserID')), 'maxUserId']],
      raw: true
    });
    const nextUserId = (maxUserIdResult?.maxUserId || 0) + 1;

    // Create user
    const user = await User.create({
      UserID: nextUserId,
      username,
      email,
      password, // Will be hashed by the beforeCreate hook
      roleId: role.id
    });

    console.log('\n✅ User created successfully!\n');
    console.log('═══════════════════════════════════════');
    console.log('   USER ACCOUNT DETAILS');
    console.log('═══════════════════════════════════════');
    console.log(`   Username: ${username}`);
    console.log(`   Email:    ${email}`);
    console.log(`   Role:     ${roleName}`);
    console.log('═══════════════════════════════════════\n');

  } catch (error) {
    console.error('❌ Error creating user:', error.message);
    process.exit(1);
  } finally {
    rl.close();
    await sequelize.close();
    process.exit(0);
  }
}

// Run the script
createUser();
