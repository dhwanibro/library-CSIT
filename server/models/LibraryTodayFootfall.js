// models/LibraryTodayFootfall.js
const { DataTypes } = require('sequelize');
const librarySequelize = require('../config/library_database');  // Use library_db connection

/**
 * Model for v_today_footfall view
 * This is a VIEW in the database, not a table, so we disable timestamps
 * and specify it as a read-only model
 */
const LibraryTodayFootfall = librarySequelize.define('LibraryTodayFootfall', {
  visit_date: {
    type: DataTypes.DATEONLY,
    allowNull: true,
    field: 'visit_date',
    primaryKey: true  // Views need a primary key for Sequelize
  },
  unique_visitors: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'unique_visitors'
  },
  total_sessions: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'total_sessions'
  },
  avg_duration_minutes: {
    type: DataTypes.DECIMAL(10, 4),
    allowNull: true,
    field: 'avg_duration_minutes'
  },
  max_duration_minutes: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'max_duration_minutes'
  },
  currently_active: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'currently_active'
  }
}, {
  tableName: 'v_today_footfall',
  timestamps: false,  // Views don't have timestamps
  freezeTableName: true
});

module.exports = LibraryTodayFootfall;
