// config/database.js — the single PostgreSQL connection (auth + library data live in one database)
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const { Sequelize } = require('sequelize');
const { types } = require('pg');

// pg returns bigint (COUNT/SUM) and numeric as strings, which the UI would concatenate
// ("12" + "3" = "123"). Parse them as numbers. Counts here never exceed 2^53.
const PARSERS = new Map([
  [20, (v) => parseInt(v, 10)], // int8
  [1700, (v) => parseFloat(v)], // numeric
  [1082, (v) => v], // date → keep 'YYYY-MM-DD'
  // timestamp without time zone holds IST wall-clock values (eSSL gate times)
  [1114, (v) => new Date(`${v.replace(' ', 'T')}+05:30`)],
]);
PARSERS.forEach((fn, oid) => types.setTypeParser(oid, fn));

const schema = process.env.DB_SCHEMA || 'public';
const statementTimeoutMs = Math.max(1000, Number(process.env.DB_STATEMENT_TIMEOUT_MS) || 120000);
if (!/^[a-z_][a-z0-9_]*$/.test(schema)) {
  throw new Error(`Invalid DB_SCHEMA "${schema}"`);
}

const sequelize = new Sequelize(
  process.env.DB_NAME || 'library_db',
  process.env.DB_USER || 'library_app',
  process.env.DB_PASSWORD || '',
  {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 5432,
    dialect: 'postgres',
    logging: false,
    timezone: 'Asia/Kolkata', // Sequelize runs SET TIME ZONE 'Asia/Kolkata' on each connection
    pool: { max: 10, min: 0, acquire: 30000, idle: 10000 },
    dialectOptions: {
      // jit=off: JIT compile time (seconds) costs more than these queries; statement_timeout stops a
      // query nobody is waiting for any more (a closed browser tab) from running for minutes.
      options: `-c search_path=${schema} -c TimeZone=Asia/Kolkata -c jit=off -c statement_timeout=${statementTimeoutMs}`,
    },
  },
);
sequelize.schemaName = schema;

// Sequelize keeps its own per-connection parser map (it parses DECIMAL as a string), which
// wins over pg's global parsers. Make ours take priority, including after Sequelize resets it.
const cm = sequelize.connectionManager;
const installParsers = () => {
  const map = cm.oidParserMap;
  const get = map.get.bind(map);
  map.get = (oid) => PARSERS.get(oid) || get(oid);
};
const clearTypeParser = cm._clearTypeParser.bind(cm);
cm._clearTypeParser = () => {
  clearTypeParser();
  installParsers();
};
installParsers();

if (process.env.NODE_ENV !== 'test') {
  sequelize
    .authenticate()
    .then(() => console.log(`✅ Connected to PostgreSQL ${process.env.DB_NAME || 'library_db'} (schema ${schema})`))
    .catch((err) => {
      console.error('❌ Error connecting to PostgreSQL:', err.message);
      console.warn('⚠️  Continuing without database...');
    });
}

module.exports = sequelize;
