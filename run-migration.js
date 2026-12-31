const { sequelize } = require('./backend/models');
const { DataTypes } = require('sequelize');

async function migrate() {
  try {
    const queryInterface = sequelize.getQueryInterface();
    const tables = await queryInterface.showAllTables();
    
    const targets = [
      { table: 'guru', column: 'foto', type: DataTypes.STRING },
      { table: 'siswa', column: 'foto', type: DataTypes.STRING },
      { table: 'orang_tua', column: 'foto', type: DataTypes.STRING },
      { table: 'jurnal', column: 'ai_analisis', type: DataTypes.TEXT('long') }
    ];

    for (const target of targets) {
      const tableInfo = await queryInterface.describeTable(target.table);
      if (!tableInfo[target.column]) {
        console.log(`Adding column ${target.column} to ${target.table}...`);
        await queryInterface.addColumn(target.table, target.column, {
          type: target.type || DataTypes.STRING,
          allowNull: true
        });
        console.log(`Successfully added ${target.column} to ${target.table}.`);
      } else {
        console.log(`Column ${target.column} already exists in ${target.table}.`);
      }
    }

    const [nipColumns] = await sequelize.query("SHOW COLUMNS FROM guru LIKE 'nip'");
    if (nipColumns.length > 0 && nipColumns[0].Null === 'NO') {
      console.log('Making guru.nip nullable...');
      await sequelize.query('ALTER TABLE guru MODIFY COLUMN nip VARCHAR(255) NULL DEFAULT NULL');
      console.log('Successfully made guru.nip nullable.');
    } else {
      console.log('Column guru.nip is already nullable.');
    }

    if (!tables.includes('jurnal_analisis_log')) {
      console.log('Creating table jurnal_analisis_log...');
      await sequelize.query(
        "CREATE TABLE IF NOT EXISTS `jurnal_analisis_log` (" +
        "`id` INT AUTO_INCREMENT PRIMARY KEY, " +
        "`jurnal_id` INT NOT NULL, " +
        "`skor_kekayaan` INT NOT NULL DEFAULT 0, " +
        "`level_kekayaan` VARCHAR(16) NOT NULL DEFAULT 'rendah', " +
        "`mode` VARCHAR(32) NOT NULL DEFAULT 'pemandu_refleksi', " +
        "`is_fallback` TINYINT(1) NOT NULL DEFAULT 0, " +
        "`fallback_reason` VARCHAR(64) NULL, " +
        "`sumber` VARCHAR(160) NULL, " +
        "`model_ai` VARCHAR(80) NULL, " +
        "`waktu_pemrosesan_ms` INT NOT NULL DEFAULT 0, " +
        "`pemicu` VARCHAR(40) NOT NULL DEFAULT 'guru_analisis', " +
        "`user_id` INT NULL, " +
        "`user_role` VARCHAR(20) NULL, " +
        "`createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, " +
        "`updatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, " +
        "INDEX `idx_jim_log_jurnal` (`jurnal_id`), " +
        "INDEX `idx_jim_log_created` (`createdAt`), " +
        "INDEX `idx_jim_log_fallback` (`is_fallback`)" +
        ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
      );
      console.log('Successfully created table jurnal_analisis_log.');
    } else {
      console.log('Table jurnal_analisis_log already exists.');
    }

    console.log('Migration completed successfully.');
    process.exit(0);
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
}

migrate();
