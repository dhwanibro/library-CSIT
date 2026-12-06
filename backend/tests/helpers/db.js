// tests/helpers/db.js — database helpers for tests (always the library_test schema)
const sequelize = require('../../config/database');
const { migrate } = require('../../db/migrate');
const { istDateString } = require('../../utils/istDate');

const SCHEMA = 'library_test';
const q = (sql, opts = {}) => sequelize.query(sql, { type: 'SELECT', ...opts });

async function resetTestSchema() {
  await sequelize.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
  return migrate({ schema: SCHEMA, sequelize });
}

async function truncateLibraryData() {
  await sequelize.query(
    'TRUNCATE library_sessions, library_entry_logs, library_exit_logs, library_master, database_access RESTART IDENTITY CASCADE',
  );
}

let nextEmployeeId = 1000;
async function insertPerson({ code, name = code, batch = 'UGLE2024', gender = 'Male', email = null }) {
  nextEmployeeId += 1;
  await sequelize.query(
    `INSERT INTO library_master (employee_id, employee_name, employee_code, student_no, batch, gender, status, company_name, email)
     VALUES (:id, :name, :code, :code, :batch, :gender, 'Active', 'FLAME', :email)`,
    { replacements: { id: nextEmployeeId, name, code, batch, gender, email } },
  );
}

async function insertLog(table, code, at, device) {
  const [person] = await q('SELECT employee_name, batch FROM library_master WHERE employee_code = :code', {
    replacements: { code },
  });
  await sequelize.query(
    `INSERT INTO ${table} (department_name, employee_code, person_name, device_id, device_name, log_date)
     VALUES (:dept, :code, :name, :deviceId, :deviceName, CAST(:at AS timestamp))
     ON CONFLICT (employee_code, log_date) DO NOTHING`,
    {
      replacements: {
        dept: person?.batch || 'Unknown',
        code,
        name: person?.employee_name || code,
        deviceId: device.id,
        deviceName: device.name,
        at,
      },
    },
  );
}
const insertEntry = (code, at) => insertLog('library_entry_logs', code, at, { id: 1, name: 'Library IN-1' });
const insertExit = (code, at) => insertLog('library_exit_logs', code, at, { id: 3, name: 'Library OUT' });

const pad = (n) => String(n).padStart(2, '0');
function istDaysAgo(n, hh, mm) {
  const [y, m, d] = istDateString().split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - n));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())} ${pad(hh)}:${pad(mm)}`;
}
const istToday = (hh, mm) => istDaysAgo(0, hh, mm);

const call = (fn) => q(`SELECT * FROM ${fn}()`);
const sessions = (code) =>
  q(
    `SELECT employee_code, session_status, duration_minutes, exit_log_id, entry_time, exit_time
       FROM library_sessions ${code ? 'WHERE employee_code = :code' : ''} ORDER BY entry_time`,
    { replacements: { code } },
  );
const scalar = async (sql) => {
  const [row] = await q(sql);
  return Object.values(row)[0];
};

module.exports = {
  SCHEMA,
  resetTestSchema,
  truncateLibraryData,
  insertPerson,
  insertEntry,
  insertExit,
  istToday,
  istDaysAgo,
  call,
  sessions,
  scalar,
};
