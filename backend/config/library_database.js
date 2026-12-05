// config/library_database.js
require("dotenv").config();
const { Sequelize } = require("sequelize");

// Separate connection for library_db
const librarySequelize = new Sequelize(
  process.env.LIBRARY_DB_NAME || "library_db",
  process.env.DB_USER         || "root",
  process.env.DB_PASSWORD     || "",
  {
    host:    process.env.DB_HOST || "localhost",
    port:    process.env.DB_PORT || 3306,
    dialect: "mysql",
    logging: false,  // Set to console.log to see SQL queries
    pool: {
      max:     10,
      min:     0,
      acquire: 30000,
      idle:    10000,
    },
    timezone: '+05:30' // IST timezone
  }
);

// Test the connection
librarySequelize
  .authenticate()
  .then(() => console.log("✅ Connected to MySQL library_db database"))
  .catch(err => {
    console.error("❌ Error connecting to library_db MySQL:", err.message);
    console.warn("⚠️  Library features will not work without this database");
  });

module.exports = librarySequelize;
