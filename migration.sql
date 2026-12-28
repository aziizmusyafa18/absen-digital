-- =====================================================
-- Absen Digital - Database Migration Script
-- Untuk pengaturan jam wajib masuk dan status keterlambatan absensi
-- =====================================================

USE absen_digital;

-- 1. Tambah kolom jam_mulai ke tabel guru (jika belum ada)
-- Kolom ini akan digunakan admin untuk mengatur jam mulai wajib guru
ALTER TABLE guru ADD COLUMN IF NOT EXISTS jam_mulai TIME NULL DEFAULT NULL COMMENT 'Jam mulai wajib yang ditetapkan admin';

-- 2. Simpan status keterlambatan hasil validasi server (toleransi 10 menit)
ALTER TABLE jurnal ADD COLUMN IF NOT EXISTS status_masuk ENUM('tepat_waktu', 'terlambat') NULL DEFAULT NULL;
ALTER TABLE jurnal ADD COLUMN IF NOT EXISTS menit_keterlambatan INT NOT NULL DEFAULT 0;

-- 3. Tambah kolom catatan dan ai_analisis untuk kondisi kelas dan analisis JIM pada jurnal
ALTER TABLE jurnal ADD COLUMN IF NOT EXISTS catatan TEXT NULL DEFAULT NULL COMMENT 'Catatan kondisi kelas dari guru';
ALTER TABLE jurnal ADD COLUMN IF NOT EXISTS ai_analisis LONGTEXT NULL DEFAULT NULL COMMENT 'Hasil analisis AI ADINDA JIM';

-- 3b. Log setiap eksekusi analisis JIM per jurnal (skor kekayaan, mode, fallback, durasi)
CREATE TABLE IF NOT EXISTS jurnal_analisis_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    jurnal_id INT NOT NULL,
    skor_kekayaan INT NOT NULL DEFAULT 0,
    level_kekayaan VARCHAR(16) NOT NULL DEFAULT 'rendah',
    mode VARCHAR(32) NOT NULL DEFAULT 'pemandu_refleksi',
    is_fallback TINYINT(1) NOT NULL DEFAULT 0,
    fallback_reason VARCHAR(64) NULL,
    sumber VARCHAR(160) NULL,
    model_ai VARCHAR(80) NULL,
    waktu_pemrosesan_ms INT NOT NULL DEFAULT 0,
    pemicu VARCHAR(40) NOT NULL DEFAULT 'guru_analisis',
    user_id INT NULL,
    user_role VARCHAR(20) NULL,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_jim_log_jurnal (jurnal_id),
    INDEX idx_jim_log_created (createdAt),
    INDEX idx_jim_log_fallback (is_fallback)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 3. Buat tabel guru_kelas untuk relasi guru dengan kelas
-- Tabel ini digunakan untuk auto-fill mata pelajaran berdasarkan kelas
CREATE TABLE IF NOT EXISTS guru_kelas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    guru_id INT NOT NULL,
    kelas_id INT NOT NULL,
    mata_pelajaran VARCHAR(100) NULL DEFAULT NULL COMMENT 'Override mapel untuk kelas ini',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (guru_id) REFERENCES guru(id) ON DELETE CASCADE,
    FOREIGN KEY (kelas_id) REFERENCES kelas(id) ON DELETE CASCADE,
    UNIQUE KEY unique_guru_kelas (guru_id, kelas_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 4. Contoh data relasi guru-kelas (jalankan sesuai kebutuhan)
-- INSERT INTO guru_kelas (guru_id, kelas_id, mata_pelajaran)
-- SELECT g.id, k.id, g.mapel
-- FROM guru g, kelas k
-- WHERE g.role = 'guru' AND k.id = 1;

-- =====================================================
-- Cara Penggunaan:
-- 1. Jalankan script ini: mysql -u root -p < migration.sql
-- 2. Atau copy-paste ke MySQL Workbench/phpMyAdmin
-- =====================================================
