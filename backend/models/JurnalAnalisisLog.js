const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const JurnalAnalisisLog = sequelize.define('JurnalAnalisisLog', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  jurnal_id: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  skor_kekayaan: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  level_kekayaan: {
    type: DataTypes.STRING(16),
    allowNull: false,
    defaultValue: 'rendah'
  },
  mode: {
    type: DataTypes.STRING(32),
    allowNull: false,
    defaultValue: 'pemandu_refleksi'
  },
  is_fallback: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  fallback_reason: {
    type: DataTypes.STRING(64),
    allowNull: true
  },
  sumber: {
    type: DataTypes.STRING(160),
    allowNull: true
  },
  model_ai: {
    type: DataTypes.STRING(80),
    allowNull: true
  },
  waktu_pemrosesan_ms: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  pemicu: {
    type: DataTypes.STRING(40),
    allowNull: false,
    defaultValue: 'guru_analisis'
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  user_role: {
    type: DataTypes.STRING(20),
    allowNull: true
  }
}, {
  tableName: 'jurnal_analisis_log',
  timestamps: true,
  indexes: [
    { fields: ['jurnal_id'] },
    { fields: ['createdAt'] },
    { fields: ['is_fallback'] }
  ]
});

module.exports = JurnalAnalisisLog;
