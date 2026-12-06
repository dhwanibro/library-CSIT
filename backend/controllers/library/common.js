// controllers/library/common.js — shared helpers for the library controllers
const sequelize = require('../../config/database');
const { QueryTypes } = require('sequelize');

const LIBRARY_CAPACITY = 430; // seats

const select = (sql, replacements = {}) => sequelize.query(sql, { type: QueryTypes.SELECT, replacements });

/** Logs the real error and answers 500 without leaking SQL or stack details to the client. */
function fail(res, label, error, extra = {}) {
  console.error(`[library] ${label}:`, error);
  return res.status(500).json({ code: 'SERVER_ERROR', message: label, ...extra });
}

const num = (v, digits) => {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return 0;
  return digits === undefined ? Number(v) : Number(Number(v).toFixed(digits));
};

module.exports = { sequelize, select, fail, num, LIBRARY_CAPACITY, QueryTypes };
