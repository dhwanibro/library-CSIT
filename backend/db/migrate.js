// db/migrate.js — applies db/migrations/*.sql in filename order, once each.
//   npm run db:migrate            (schema from DB_SCHEMA, default public)
const fs = require('fs');
const path = require('path');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');
const SCHEMA_RE = /^[a-z_][a-z0-9_]*$/;

async function migrate({ schema = process.env.DB_SCHEMA || 'public', sequelize } = {}) {
  if (!SCHEMA_RE.test(schema)) throw new Error(`Invalid schema "${schema}"`);
  // eslint-disable-next-line global-require
  const db = sequelize || require('../config/database');

  await db.query(`CREATE SCHEMA IF NOT EXISTS ${schema}`);
  await db.query(
    `CREATE TABLE IF NOT EXISTS ${schema}.schema_migrations (
       filename text PRIMARY KEY,
       applied_at timestamptz DEFAULT now()
     )`,
  );
  const done = new Set(
    (await db.query(`SELECT filename FROM ${schema}.schema_migrations`, { type: 'SELECT' })).map((r) => r.filename),
  );

  const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();
  const applied = [];
  for (const file of files) {
    if (done.has(file)) continue;
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    // eslint-disable-next-line no-await-in-loop
    await db.transaction(async (transaction) => {
      // SET LOCAL keeps the schema for this transaction only; files contain $$ bodies, so the
      // whole file goes to PostgreSQL as one multi-statement query (never split on ';').
      await db.query(`SET LOCAL search_path TO ${schema}`, { transaction });
      await db.query(sql, { raw: true, transaction });
      await db.query(`INSERT INTO ${schema}.schema_migrations (filename) VALUES (:file)`, {
        replacements: { file },
        transaction,
      });
    });
    applied.push(file);
  }
  return applied;
}

module.exports = { migrate };

if (require.main === module) {
  require('dotenv').config({ path: path.join(__dirname, '../.env') });
  migrate()
    .then((applied) => {
      applied.forEach((f) => console.log(f));
      return require('../config/database').close();
    })
    .catch((err) => {
      console.error('Migration failed:', err.message);
      process.exit(1);
    });
}
