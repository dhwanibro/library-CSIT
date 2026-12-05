require("dotenv").config();
const { Sequelize } = require("sequelize");

const infirmarySequelize = new Sequelize(
  process.env.DB_NAME_INFIRMARY || "Infirmary",
  process.env.DB_USER     || "root",
  process.env.DB_PASSWORD || "",
  {
    host:    process.env.DB_HOST || "localhost",
    port:    process.env.DB_PORT || 3306,
    dialect: "mysql",
    logging: false,
    pool: {
      max:     10,
      min:     0,
      acquire: 30000,
      idle:    10000,
    },
  }
);

infirmarySequelize
  .authenticate()
  .then(() => console.log("✅ Connected to MySQL Infirmary database via Sequelize"))
  .catch(err => {
    console.error("❌ Error connecting to Infirmary MySQL:", err);
    console.warn("⚠️  Continuing without Infirmary database connection...");
    // Commented out process.exit(1) to allow server to start without Infirmary DB
    // process.exit(1);
  });

module.exports = infirmarySequelize;
