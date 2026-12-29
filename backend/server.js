const fs = require('fs');
const https = require('https');
const socketIo = require('socket.io');
require('dotenv').config();
const app = require('./app');
const { sequelize } = require('./models');
const setupSocket = require('./socket/socketHandler');
const { getAllowedOrigins, isOriginAllowed } = require('./config/cors');
const { getJwtSecret, parseCookies, AUTH_COOKIE_NAME, verifyAuthToken } = require('./utils/authTokens');

// Inisialisasi WhatsApp Gateway (otomatis terpicu karena index file mengeksekusi client.initialize())
require('./utils/whatsapp');

// Inisialisasi Cron Jobs (Peringatan Harian)
require('./utils/cron');

const PORT = process.env.PORT || 3000;
const sslKeyPath = process.env.SSL_KEY_PATH;
const sslCertPath = process.env.SSL_CERT_PATH;
const useHttps = Boolean(sslKeyPath && sslCertPath);

let server = null;
let io = null;

// Setup Socket.io dan handler realtime
const setupRealtime = (httpServer) => {
  io = socketIo(httpServer, {
    cors: {
      origin: getAllowedOrigins(),
      credentials: true,
      methods: ["GET", "POST"]
    },
    allowRequest: (req, callback) => {
      const origin = req.headers.origin;
      if (origin && !isOriginAllowed(origin, req)) {
        return callback('Origin not allowed', false);
      }
      return callback(null, true);
    }
  });

  io.use((socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers.cookie || '');
      const token = cookies[AUTH_COOKIE_NAME];
      if (!token) return next(new Error('Unauthorized'));
      const user = verifyAuthToken(token);
      if (user.role !== 'admin' && user.role !== 'guru') {
        return next(new Error('Forbidden'));
      }
      socket.user = { id: user.id, role: user.role, nama: user.nama };
      next();
    } catch (error) {
      next(new Error('Unauthorized'));
    }
  });

  setupSocket(io);
  app.set('io', io);
};

// Initialize database and sync models
const initializeDatabase = async () => {
  try {
    await sequelize.authenticate();
    console.log('✅ Database connection established successfully.');

    // Di Docker/Produksi dengan data yang sudah di-import manual, 
    // kita matikan sync() agar tidak bentrok dengan constraint SQL lokal.
    if (process.env.NODE_ENV !== 'production') {
      await sequelize.sync();
      console.log('✅ Database synchronized successfully.');
    } else {
      console.log('ℹ️  Skipping database sync in production mode.');
    }

    // Pastikan kolom status keterlambatan jurnal dan data orang tua tersedia
    try {
      const [colsStatusMasuk] = await sequelize.query("SHOW COLUMNS FROM `jurnal` LIKE 'status_masuk'");
      if (colsStatusMasuk.length === 0) {
        await sequelize.query("ALTER TABLE `jurnal` ADD COLUMN `status_masuk` ENUM('tepat_waktu', 'terlambat') NULL DEFAULT NULL");
      }
      const [colsMenitKeterlambatan] = await sequelize.query("SHOW COLUMNS FROM `jurnal` LIKE 'menit_keterlambatan'");
      if (colsMenitKeterlambatan.length === 0) {
        await sequelize.query("ALTER TABLE `jurnal` ADD COLUMN `menit_keterlambatan` INT NOT NULL DEFAULT 0");
      }
      const [colsCatatan] = await sequelize.query("SHOW COLUMNS FROM `jurnal` LIKE 'catatan'");
      if (colsCatatan.length === 0) {
        await sequelize.query("ALTER TABLE `jurnal` ADD COLUMN `catatan` TEXT NULL DEFAULT NULL");
      }
      const [colsAiAnalisis] = await sequelize.query("SHOW COLUMNS FROM `jurnal` LIKE 'ai_analisis'");
      if (colsAiAnalisis.length === 0) {
        await sequelize.query("ALTER TABLE `jurnal` ADD COLUMN `ai_analisis` LONGTEXT NULL DEFAULT NULL");
      }

      // Tabel log setiap eksekusi analisis JIM (skor, mode, fallback, durasi)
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
      const [colsNoHpOrtu] = await sequelize.query("SHOW COLUMNS FROM `siswa` LIKE 'no_hp_ortu'");
      if (colsNoHpOrtu.length === 0) {
        await sequelize.query("ALTER TABLE `siswa` ADD COLUMN `no_hp_ortu` VARCHAR(255) NULL");
      }
      const [colsNamaOrtu] = await sequelize.query("SHOW COLUMNS FROM `siswa` LIKE 'nama_ortu'");
      if (colsNamaOrtu.length === 0) {
        await sequelize.query("ALTER TABLE `siswa` ADD COLUMN `nama_ortu` VARCHAR(255) NULL");
      }

      // Pastikan enum status absensi mendukung 'sakit' (dipakai modul rekap, chatbot, dan konteks akademik)
      const [colsStatusAbsensi] = await sequelize.query("SHOW COLUMNS FROM `absensi` LIKE 'status'");
      if (colsStatusAbsensi.length > 0 && !/sakit/i.test(String(colsStatusAbsensi[0].Type || ''))) {
        await sequelize.query("ALTER TABLE `absensi` MODIFY COLUMN `status` ENUM('hadir', 'izin', 'sakit', 'tanpa_ket') NOT NULL DEFAULT 'hadir'");
      }

      // Pastikan indeks komposit penting untuk percepatan query dashboard guru tersedia
      const ensureIndex = async (table, indexName, createSql) => {
        const [rows] = await sequelize.query(`SHOW INDEX FROM \`${table}\` WHERE Key_name = ?`, {
          replacements: [indexName],
        });
        if (!rows || rows.length === 0) {
          await sequelize.query(createSql);
        }
      };
      await ensureIndex('jurnal', 'idx_jurnal_guru_tanggal', 'CREATE INDEX idx_jurnal_guru_tanggal ON `jurnal` (`guru_id`, `tanggal`)');
      await ensureIndex('jurnal', 'idx_jurnal_guru_created', 'CREATE INDEX idx_jurnal_guru_created ON `jurnal` (`guru_id`, `createdAt`)');
      await ensureIndex('nilai', 'idx_nilai_guru_created', 'CREATE INDEX idx_nilai_guru_created ON `nilai` (`guru_id`, `createdAt`)');
      await ensureIndex('nilai', 'idx_nilai_guru_kelas_mapel', 'CREATE INDEX idx_nilai_guru_kelas_mapel ON `nilai` (`guru_id`, `kelas_id`, `mata_pelajaran`(100))');
      await ensureIndex('siswa', 'idx_siswa_kelas_status_nama', 'CREATE INDEX idx_siswa_kelas_status_nama ON `siswa` (`kelas_id`, `status`(32), `nama`(100))');
    } catch (colErr) {
      console.warn('⚠️ Warning checking/adding schema columns:', colErr.message);
    }

  } catch (error) {
    console.error('❌ Unable to connect to the database:', error);
    process.exit(1);
  }
};

// Start server
const startServer = async () => {
  // Gagal cepat jika rahasia JWT belum dikonfigurasi dengan benar
  getJwtSecret();
  await initializeDatabase();

  if (useHttps) {
    const credentials = {
      key: fs.readFileSync(sslKeyPath),
      cert: fs.readFileSync(sslCertPath)
    };
    server = https.createServer(credentials, app);
    setupRealtime(server);
    server.listen(PORT, () => {
      console.log(`🚀 Server is running on https://localhost:${PORT}`);
      console.log(`📡 Socket.io is ready for realtime connections`);
    });
  } else {
    // Pengembangan lokal atau deployment di balik reverse proxy yang menangani TLS
    server = app.listen(PORT, () => {
      console.log(`🚀 Server is running on port ${PORT} (TLS ditangani reverse proxy di production)`);
      console.log(`📡 Socket.io is ready for realtime connections`);
    });
    setupRealtime(server);
  }
};

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  console.error('Unhandled Promise Rejection:', err);
  if (server) {
    server.close(() => {
      process.exit(1);
    });
  } else {
    process.exit(1);
  }
});

startServer();
