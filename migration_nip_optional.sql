-- =====================================================
-- Absen Digital - Migration Script: NIP Opsional
-- NIP tidak wajib diisi untuk guru non-PNS.
-- Unique index tetap dipertahankan; MySQL mengizinkan banyak NULL.
-- =====================================================

USE absen_digital;

ALTER TABLE guru MODIFY COLUMN nip VARCHAR(255) NULL DEFAULT NULL;
