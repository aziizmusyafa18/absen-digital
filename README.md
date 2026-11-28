# ADINDA - Absensi Digital, Informasi Nilai, & Dokumentasi Agenda

**Sistem Administrasi Digital, Kehadiran Siswa, Informasi Nilai, Agenda Guru, dan Kecerdasan Buatan (AI Pedagogik & BK) untuk SMK/SMA**

[Fitur Unggulan](#-fitur-unggulan) • [Kecerdasan Buatan (AI)](#-fitur-kecerdasan-buatan-ai) • [Tech Stack](#️-tech-stack) • [Database Schema](#-database-schema) • [Instalasi](#-instalasi) • [Pengujian](#-pengujian-otomatis-test-suite) • [Akun Default](#-akun-default)

---

## 📝 Overview

**ADINDA** (*Absensi Digital, Informasi Nilai, & Dokumentasi Agenda*) adalah platform modern manajemen akademik sekolah yang dirancang untuk SMK dan SMA. Sistem ini mengintegrasikan pencatatan kehadiran siswa secara real-time, penilaian akademik, agenda KBM guru, gateway WhatsApp otomatis, serta modul analisis kecerdasan buatan (**Google Gemini AI**) untuk evaluasi pedagogik jurnal guru dan deteksi dini pola ketidakhadiran siswa oleh Bimbingan Konseling (BK) dan Wali Kelas.

---

## ✨ Fitur Unggulan

### 👨‍🏫 Portal Guru
* **Input Absensi Real-Time & Bukti Foto Kamera**: Absensi per mata pelajaran dilengkapi foto kamera KBM langsung.
* **Smart Jam Wajib Masuk & Toleransi Keterlambatan**: Perhitungan otomatis status kedatangan (*Tepat Waktu* atau *Terlambat X menit*) berdasarkan jam wajib masuk yang ditetapkan admin dengan batas toleransi 10 menit.
* **Detail Jurnal Pembelajaran KBM**: Dokumentasi materi, jam selesai, dan catatan kondisi kelas.
* **Evaluasi Kekayaan Jurnal (AI Preview)**: Fitur pengecekan instan saat guru mengetik catatan kelas untuk memberikan tips pedagogik langsung agar jurnal lebih kaya dan bermakna.
* **Asisten Jurnal ADINDA (JIM v1.0)**: Modal "Cermin Reflektif" pada riwayat KBM guru untuk melihat analisis dinamika kelas, pertanyaan reflektif, atau saran perbaikan KBM berikutnya.
* **Input Nilai & Ekspor Excel**: Penginputan nilai tugas/harian/ujian per kelas dan unduh rekapitulasi nilai berformat Excel (`.xlsx`).

### 🛠️ Dashboard Admin & Kurikulum
* **Monitoring Absensi Real-Time**: Pemantauan langsung KBM yang sedang berlangsung melalui WebSocket (Socket.io) dengan peringatan suara (*Text-to-Speech*) otomatis jika guru terlambat masuk kelas.
* **Insight Jurnal Kurikulum (JIM Overview)**: Rangkuman pedagogik sekolah untuk membaca tren kualitas jurnal, hambatan belajar siswa, aktivitas KBM dominan, dan rekomendasi kebijakan kurikulum tanpa membaca ratusan jurnal secara manual.
* **Manajemen Data Master Terpadu**: CRUD Kelas, Siswa, Guru, Jurusan, Mata Pelajaran, dan penetapan jadwal `Guru-Kelas`.
* **WhatsApp Gateway Management**: Monitor koneksi WhatsApp Web, QR code scanner, trigger rekap manual, dan antrean pengiriman pesan.

### 👨‍👩‍👦 Portal Publik & Orang Tua
* **Cek Kehadiran Mandiri**: Pencarian riwayat kehadiran siswa berdasarkan NIS atau Nama.
* **Dashboard Orang Tua**: Tampilan riwayat kehadiran harian siswa, mata pelajaran yang dipelajari, status kehadiran, dan foto kegiatan KBM.
* **Pemberitahuan WhatsApp Otomatis**: Menerima laporan rekap ketidakhadiran harian personal dari sekolah.

---

## 🤖 Fitur Kecerdasan Buatan (AI)

Sistem ADINDA dilengkapi modul AI tingkat lanjut berbasis **Google Gemini**:

### 1. 📖 ADINDA Journal Intelligence Module (JIM v1.0)
Modul evaluasi pedagogik jurnal KBM berbasis arsitektur **3 Lapis**:

```text
┌────────────────────────────────────────────────────────────────────────┐
│ Lapis 1: Penilaian Kekayaan Input (Richness Assessment 1–10)           │
│ - Dihitung secara deterministik oleh backend sebelum memanggil AI      │
│ - Metrik: Panjang catatan, kata kunci kondisi, tindak lanjut, respons  │
└────────────────────────────────────┬───────────────────────────────────┘
                                     │
                                     ▼
┌────────────────────────────────────────────────────────────────────────┐
│ Lapis 2: Pemilihan Strategi Prompt Adaptif (Adaptive Prompt Selection) │
│ ├─ Skor 1–3 (Rendah)  ➜ Mode A: "Pemandu Refleksi" (Anti-Halusinasi)   │
│ ├─ Skor 4–6 (Sedang)  ➜ Mode B: "Analisis Terbatas" (Perlu Validasi)   │
│ └─ Skor 7–10 (Tinggi) ➜ Mode C: "Analisis Substantif" (Penuh & Rinci)  │
└────────────────────────────────────┬───────────────────────────────────┘
                                     │
                                     ▼
┌────────────────────────────────────────────────────────────────────────┐
│ Lapis 3: Kalibrasi Kedalaman Output (Depth Calibration)                │
│ - Jurnal Minim: Umpan balik singkat terarah pada kelengkapan reflektif │
│ - Jurnal Kaya : Analisis mendalam berbasis kutipan asli teks guru      │
└────────────────────────────────────────────────────────────────────────┘
```

* **Prinsip "Cermin Reflektif"**: Bertindak sebagai analis pedagogik suportif, bukan penilai atau pengawas.
* **Guardrails Ketat**:
  * Mengakui keterbatasan data (tidak berhalusinasi saat data minim).
  * Bersifat non-judgmental (tidak menghakimi guru).
  * Berbasis bukti tekstual langsung dari catatan guru.
  * Pelabelan ketidakpastian wajib (`perlu_validasi`).
  * Anonimisasi nama siswa secara otomatis.
* **Generator Fallback Deterministik**: Jika kuota API Gemini habis atau offline, sistem tetap 100% fungsional menghasilkan struktur JSON analisis yang valid.

### 2. 🛡️ Deteksi Pola Ketidakhadiran Siswa (AI BK & Wali Kelas)
* **Analisis Riwayat 4 Minggu**: Mengekstrak tren kehadiran mingguan, distribusi hari, dan mata pelajaran tertentu.
* **Deteksi Pola Perilaku**:
  * *Senin Syndrome* (kecenderungan alpa setiap awal pekan pasca-libur).
  * *Gradual Decline* (penurunan kehadiran bertahap dari minggu ke minggu).
  * *Alpa Berturut-turut* (peringatan kritis $\ge 3$ sesi tanpa keterangan).
  * *Penghindaran Mata Pelajaran Tertentu*.
* **Rekomendasi Intervensi**: Rencana tindakan spesifik terpisah untuk Guru BK (pendekatan konseling psikologis) dan Wali Kelas (dialog motivasi).
* **Draft WhatsApp Orang Tua**: Pesan empati siap kirim yang menyoroti risiko akademik jika tren tidak membaik.

### 3. 💬 Chatbot Asisten AI Akademik
* Widget chatbot interaktif di dashboard untuk menjawab pertanyaan seputar kehadiran, keaktifan, materi, dan nilai siswa.
* Dilengkapi *guardrails* akademik ketat yang menolak pertanyaan di luar topik sekolah (hiburan, resep, politik, dll.) dengan santun.

### 4. 📲 Notifikasi WhatsApp Otomatis
* **Rekap Harian Jam 14:00 WIB**: Menggunakan Node-Cron untuk otomatis merangkum ketidakhadiran siswa dan mengirimkan pesan santun ke nomor WhatsApp orang tua.
* **Warning 75% Kehadiran**: Peringatan dini bulanan untuk siswa yang tingkat kehadirannya di bawah ambang batas kelulusan.

---

## 🛠️ Tech Stack

| Komponen | Teknologi | Keterangan |
| :--- | :--- | :--- |
| **Runtime** | Node.js (v18+) | Platform eksekusi JavaScript |
| **Framework** | Express.js (v5) | RESTful API dan routing |
| **Database** | MySQL / MariaDB | Relational Database Management System |
| **ORM** | Sequelize (v6) | Pemodelan data relasional dan query builder |
| **Realtime** | Socket.io (v4) | Notifikasi keterlambatan dan absensi real-time |
| **Kecerdasan Buatan** | Google Gemini AI | `@google/generative-ai` (Gemini 3.5 Flash Lite / Pro) |
| **WhatsApp Gateway**| WhatsApp-Web.js | Puppeteer headless/headed WhatsApp automation |
| **Penjadwal** | Node-Cron | Eksekusi background job harian otomatis |
| **Spreadsheet** | ExcelJS | Pembangkit laporan Excel berformat kompleks |
| **Keamanan** | JWT & BcryptJS | Autentikasi token dan enkripsi kata sandi |
| **Frontend** | Bootstrap 5 & Vanilla JS | Antarmuka responsif tanpa beban framework berat |

---

## 📊 Database Schema

Struktur relasi tabel utama dalam ADINDA:

```text
┌─────────────────┐       ┌─────────────────┐       ┌─────────────────┐
│      Guru       │       │      Kelas      │       │     Jurusan     │
├─────────────────┤       ├─────────────────┤       ├─────────────────┤
│ id (PK)         │       │ id (PK)         │       │ id (PK)         │
│ nama, nip       │       │ nama, tingkat   │       │ nama            │
│ mapel           │       │ jurusan_id (FK)─┼───────┤ singkatan       │
│ jam_mulai       │       └────────┬────────┘       └─────────────────┘
│ foto            │                │
└────────┬────────┘                │
         │         ┌───────────────┴───────────────┐
         │         │                               │
         ▼         ▼                               ▼
┌─────────────────────────┐             ┌─────────────────────┐
│         Jurnal          │             │        Siswa        │
├─────────────────────────┤             ├─────────────────────┤
│ id (PK)                 │             │ id (PK)             │
│ guru_id, kelas_id (FK)  │             │ nis, nama, kelamin  │
│ tanggal, jam_mulai      │             │ kelas_id (FK)       │
│ jam_selesai, mapel      │             │ no_hp_ortu          │
│ materi, catatan         │             │ nama_ortu, foto     │
│ foto_kegiatan           │             └──────────┬──────────┘
│ status_masuk            │                        │
│ menit_keterlambatan     │                        │
│ ai_analisis (LONGTEXT)  │◄──(Hasil JIM v1.0)     │
└────────┬────────────────┘                        │
         │                                         │
         ▼                                         ▼
┌─────────────────────────────────────────────────────────────┐
│                           Absensi                           │
├─────────────────────────────────────────────────────────────┤
│ id (PK), jurnal_id (FK), siswa_id (FK), status, keterangan  │
└─────────────────────────────────────────────────────────────┘
```

---

## 🚀 Instalasi

### 1. Prasyarat
* Node.js v18.0.0 atau lebih tinggi
* MySQL Server (XAMPP, MySQL Installer, atau Docker)
* Google Chrome (untuk engine WhatsApp-Web.js)

### 2. Langkah Instalasi

```bash
# 1. Clone repositori
git clone <repository-url>
cd absen-digital

# 2. Pasang dependensi
npm install

# 3. Konfigurasi Environment
# Salin atau buat file .env di direktori root proyek
```

### 3. Konfigurasi `.env`

```dotenv
PORT=3000
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=
DB_NAME=absen_digital

JWT_SECRET=kunci_rahasia_adinda_jwt_2026

# Google Gemini AI
GEMINI_API_KEY=AIzaSyYourGeminiApiKeyHere
GEMINI_MODEL=gemini-3.5-flash-lite
```

### 4. Setup Database & Migrasi

Buat database `absen_digital` di MySQL, lalu impor skema dasar:
```bash
# Impor skema tabel awal
mysql -u root -p absen_digital < absen_digital.sql

# Jalankan migrasi kolom terbaru (ai_analisis, foto, jam_mulai, dll.)
node run-migration.js
```

### 5. Menjalankan Aplikasi

```bash
# Mode Produksi
npm start

# Mode Pengembangan (Nodemon dengan auto-reload)
npm run dev
```

Buka peramban di `http://localhost:3000` untuk mengakses aplikasi.

---

## 🧪 Pengujian Otomatis (Test Suite)

Proyek ini dilengkapi rangkaian pengujian unit dan integrasi mandiri:

```bash
# 1. Pengujian ADINDA Journal Intelligence Module (JIM v1.0)
# Menguji penilaian kekayaan deterministik (Lapis 1), pemetaan mode adaptif (Lapis 2),
# validasi skema JSON Mode A/B/C (Lapis 3), guardrail anonimisasi, dan fallback generator
node test-journal-ai.js

# 2. Pengujian Deteksi Pola Ketidakhadiran (AI BK & Wali Kelas)
# Menguji deteksi Senin Syndrome, Gradual Decline, 3x Alpa berturut-turut, dan koneksi Gemini
node test-pattern-ai.js
```

---

## 🔑 Akun Default

Setelah database siap, gunakan akun berikut untuk masuk:

| Role | Username / NIP | Password | Akses Halaman |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin` | `admin123` | `admin.html`, `admin-master-data.html`, `admin-rekap.html`, `admin-whatsapp.html` |
| **Guru** | `123456` (NIP Guru) | `password` | `guru.html` |
| **Publik / Ortu** | *(Tanpa Login)* | - | `ortu.html` |

---

## 📄 Lisensi

Proyek ini dilisensikan di bawah [MIT License](LICENSE).

<p align="center">
  <strong>ADINDA</strong> • Dibuat dengan dedikasi untuk kemajuan mutu pendidikan dan administrasi sekolah digital di Indonesia 🇮🇩
</p>
