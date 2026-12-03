-- Jalankan pada database: db_undangan_guru_besar
-- (server.js juga otomatis membuat & memigrasi tabel ini jika sudah ada)

CREATE DATABASE IF NOT EXISTS db_undangan_guru_besar
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE db_undangan_guru_besar;

CREATE TABLE IF NOT EXISTS tamu (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  token VARCHAR(32) NOT NULL UNIQUE,
  nama VARCHAR(150) NOT NULL,
  instansi VARCHAR(200) DEFAULT NULL,
  no_wa VARCHAR(30) DEFAULT NULL,
  status ENUM('belum', 'hadir_luring', 'hadir_daring', 'tidak', 'hadir') NOT NULL DEFAULT 'belum',
  jumlah TINYINT UNSIGNED NOT NULL DEFAULT 1,
  alasan VARCHAR(300) DEFAULT NULL,
  ucapan TEXT DEFAULT NULL,
  confirmed_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_status (status),
  INDEX idx_nama (nama)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tamu_admins (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(64) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
