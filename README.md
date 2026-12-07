# ADINDA - Absensi Digital, Informasi Nilai, & Dokumentasi Agenda

**Sistem Administrasi Digital, Kehadiran Siswa, Informasi Nilai, Agenda Guru, dan Kecerdasan Buatan (AI Pedagogik & BK) untuk SMK/SMA**

[Fitur Unggulan](#-fitur-unggulan) • [Kecerdasan Buatan (AI)](#-fitur-kecerdasan-buatan-ai) • [Tech Stack](#️-tech-stack) • [Database Schema](#-database-schema) • [Instalasi](#-instalasi) • [Pengujian](#-pengujian-otomatis-test-suite) • [Akun Default](#-akun-default)

---

## 📝 Overview

**ADINDA** (*Absensi Digital, Informasi Nilai, & Dokumentasi Agenda*) adalah platform modern manajemen akademik sekolah yang dirancang untuk SMK dan SMA. Sistem ini mengintegrasikan pencatatan kehadiran siswa secara real-time, penilaian akademik, agenda KBM guru, gateway WhatsApp otomatis, serta modul analisis kecerdasan buatan (**Google Gemini AI**) untuk evaluasi pedagogik jurnal guru dan deteksi dini pola ketidakhadiran siswa oleh Bimbingan Konseling (BK) dan Wali Kelas.

### 🆕 Update Terbaru (2026)
* **ADINDA JIM v1.0** - Adaptive AI Journal Analysis dengan 3 mode (Pemandu Refleksi, Analisis Terbatas, Analisis Substantif)
* **Preview Kekayaan Jurnal Real-time** - Scoring 1-10 dan tips pedagogik instan saat guru menulis
* **Saran Suasana Kelas Seru** - Ide konkret aktivitas interaktif (ice breaking, kuis Kahoot, mini-game kelompok)
* **Real-time WIB Clock Sync** - Jam digital sinkronisasi otomatis dengan timezone server
* **Socket.io Live Notifications** - Broadcast instant ke admin saat guru submit absensi
* **Chatbot Asisten Akademik** - Natural language query untuk data siswa/kelas
* **Export Excel Professional** - Laporan nilai dengan styling ExcelJS (borders, bold headers, alternating rows)
* **Mobile Bottom Navigation** - Quick access 4 view utama di mobile
* **Native Camera Integration** - Foto kegiatan KBM langsung dari device camera

---

## ✨ Fitur Unggulan

### 👨‍🏫 Portal Guru

#### **Dashboard Ringkasan Kerja (Workspace)**
* **Real-Time WIB Clock Sync**: Jam digital sinkronisasi otomatis dengan server timezone Asia/Jakarta, update setiap 15 detik.
* **Metrics Cards Real-time**: 4 kartu statistik dinamis (Kelas Diampu, Total Siswa, Absensi Hari Ini, Kehadiran Tercatat).
* **Jadwal Mengajar Hari Ini**: Status kelas otomatis (*Akan Berlangsung*, *Sedang Berlangsung*, *Selesai*, *Jam Belum Diatur*) berdasarkan validasi jam wajib masuk.
* **Progres Absensi, Jurnal & Nilai**: Progress bar per kelas dengan badge status kelengkapan (Absensi Selesai, Jurnal Selesai, Nilai Lengkap/Sebagian).
* **Pengingat & Informasi Dinamis**: Alert otomatis untuk kelas yang belum diabsen, jam belum diatur, atau jurnal yang perlu refleksi lebih mendalam.
* **Aktivitas Terbaru**: Timeline 8 aktivitas terakhir dari absensi, jurnal, dan input nilai dengan timestamp WIB.
* **Quick Access Siswa Berisiko**: Shortcut langsung ke analisis pola ketidakhadiran AI untuk intervensi wali kelas dan BK.

#### **Absensi & Jurnal Mengajar**
* **Input Absensi Real-Time & Bukti Foto Kamera**: Absensi per mata pelajaran dengan 3 status (Hadir/Izin/Alpha) dilengkapi foto kamera KBM langsung menggunakan Native Camera API.
* **Quick Action "Semua Hadir"**: Tombol cepat untuk set seluruh siswa hadir sekaligus dengan satu klik.
* **Live Summary Counter**: Penghitungan real-time jumlah H/I/A yang terupdate otomatis saat status diubah.
* **Search Bar Siswa**: Pencarian cepat nama siswa dalam daftar kehadiran.
* **Smart Jam Wajib Masuk & Toleransi Keterlambatan**: Perhitungan otomatis status kedatangan (*Tepat Waktu* atau *Terlambat X menit*) berdasarkan jam wajib masuk yang ditetapkan admin dengan batas toleransi 10 menit.
* **Detail Jurnal Pembelajaran KBM**: Dokumentasi materi, jam selesai, mata pelajaran, dan catatan kondisi kelas.
* **🆕 Preview Kekayaan Jurnal Real-time (JIM Detection)**: Tombol "Evaluasi Catatan" memberikan scoring 1-10 dan tips pedagogik instan saat guru mengetik untuk memperkaya refleksi.
* **🆕 Saran Suasana Kelas Seru**: Jika catatan minim, AI memberikan 3-5 ide aktivitas interaktif konkret (ice breaking 2-3 menit, kuis Kahoot/Quizizz, mini-game kelompok, estafet soal, pecah ceramah jadi segmen 10-15 menit).
* **🆕 Asisten Jurnal ADINDA (JIM v1.0)**: Button "Analisis" pada riwayat absensi membuka modal "Cermin Reflektif" untuk melihat analisis dinamika kelas, pertanyaan reflektif, saran konkret KBM berikutnya, dan ide aktivitas kelas.
* **Socket.io Real-time Notification**: Broadcast otomatis ke admin setelah submit absensi dengan payload lengkap (kelas, mata pelajaran, H/I/A count, foto, status terlambat).
* **Riwayat Absensi & Jurnal**: Tabel 50 jurnal terakhir dengan kolom analisis AI per jurnal dan refresh button.

#### **Input & Rekap Nilai**
* **Input Nilai Batch per Kelas**: Form input nilai dengan validasi 0-100 untuk seluruh siswa sekaligus.
* **Load Nilai Existing**: Otomatis menampilkan nilai yang sudah pernah diinput untuk kelas yang dipilih.
* **Mata Pelajaran & Keterangan Custom**: Fleksibel untuk berbagai jenis penilaian (Ulangan Harian, Tugas, UTS, UAS).
* **Riwayat Nilai Terbaru**: Tabel riwayat nilai dengan timestamp dan refresh button.
* **🆕 Export Nilai ke Excel Professional**: Unduh rekapitulasi nilai berformat `.xlsx` (harian/bulanan) dengan styling ExcelJS (bold headers, borders, alternating rows, background abu-abu).
* **Unsaved Changes Warning**: Peringatan otomatis sebelum meninggalkan halaman jika ada perubahan yang belum disimpan.

#### **🆕 Chatbot Asisten Akademik**
* **Fixed Widget Responsif**: Posisi bottom-right desktop, above bottom nav di mobile (tidak tertutup navigasi).
* **Natural Language Query**: Tanya jawab tentang data siswa, kehadiran, jurnal kelas, dan nilai menggunakan bahasa natural.
* **Bearer Token Authentication**: Terintegrasi penuh dengan sistem autentikasi JWT.
* **Chat Bubbles dengan Formatting**: Message bubbles user/AI dengan HTML formatting untuk emphasis.
* **Loading State & Error Handling**: Indikator loading saat request API dan fallback message jika error.

### 🛠️ Dashboard Admin & Kurikulum
* **Monitoring Absensi Real-Time**: Pemantauan langsung KBM yang sedang berlangsung melalui WebSocket (Socket.io) dengan peringatan suara (*Text-to-Speech*) otomatis jika guru terlambat masuk kelas.
* **Insight Jurnal Kurikulum (JIM Overview)**: Rangkuman pedagogik sekolah untuk membaca tren kualitas jurnal, hambatan belajar siswa, aktivitas KBM dominan, dan rekomendasi kebijakan kurikulum tanpa membaca ratusan jurnal secara manual.
* **Manajemen Data Master Terpadu**: CRUD Kelas, Siswa, Guru, Jurusan, Mata Pelajaran, dan penetapan jadwal `Guru-Kelas` dengan jam wajib masuk per kelas.
* **WhatsApp Gateway Management**: Monitor koneksi WhatsApp Web, QR code scanner, trigger rekap manual, dan antrean pengiriman pesan.
* **Export Rekap Kehadiran**: Unduh laporan kehadiran dalam format Excel dengan filter tanggal dan kelas.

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

**Mode A - Pemandu Refleksi (Skor 1-3):**
* 3-4 pertanyaan reflektif dipersonalisasi berdasarkan materi dan catatan singkat guru
* **🆕 3-5 Saran Konkret Suasana Kelas Seru**: Ide aktivitas interaktif untuk mengatasi kelas mengantuk/ramai/pasif:
  - Ice breaking & peregangan 2-3 menit
  - Kuis interaktif berhadiah poin (Quizizz, Kahoot, adu cepat angkat kartu)
  - Mini-game kelompok / estafet soal
  - Pecah penjelasan jadi segmen 10-15 menit
  - Permainan aba-aba fokus (attention grabber)
  - Tantangan berbatas waktu + papan skor
* Aspek yang belum tercatat untuk pertemuan berikutnya
* Tidak ada scoring kualitas mengajar (non-judgmental)

**Mode B - Analisis Terbatas (Skor 4-6):**
* Observasi eksplisit dari catatan guru
* Sinyal tersirat dengan label `perlu_validasi`
* 1-3 hipotesis pembelajaran
* Aspek yang belum dapat disimpulkan

**Mode C - Analisis Substantif (Skor 7-10):**
* Semua fitur Mode B
* Topik utama (materi, aktivitas, hambatan, keberhasilan, rencana)
* Sentimen & nada reflektif guru (positif/netral/negatif, antusias/frustrasi/reflektif/cemas)
* 2-4 saran konkret untuk pertemuan berikutnya
* Kekuatan yang tampak dari jurnal

**Guardrails & Reliability:**
* **Prinsip "Cermin Reflektif"**: Bertindak sebagai analis pedagogik suportif, bukan penilai atau pengawas.
* **Guardrails Ketat**:
  * Mengakui keterbatasan data (tidak berhalusinasi saat data minim).
  * Bersifat non-judgmental (tidak menghakimi guru).
  * Berbasis bukti tekstual langsung dari catatan guru.
  * Pelabelan ketidakpastian wajib (`perlu_validasi`).
  * Anonimisasi nama siswa secara otomatis.
* **Gemini Model Fallback Chain**: `gemini-3.5-flash-lite` → `gemini-flash-lite-latest` → `gemini-3.5-flash` → `gemini-1.5-flash`
* **Generator Fallback Deterministik**: Jika kuota API Gemini habis atau offline, sistem tetap 100% fungsional menghasilkan struktur JSON analisis yang valid berbasis rule-based.
* **Cache Mechanism**: Analisis disimpan di kolom `Jurnal.ai_analisis` (JSON field) untuk efisiensi token usage.

### 2. 🛡️ Deteksi Pola Ketidakhadiran Siswa (AI BK & Wali Kelas)
> **Catatan**: Fitur ini memiliki UI lengkap di panel guru, namun backend endpoint (`/api/guru/kelas/:kelasId/analisis`) masih dalam pengembangan.

* **Analisis Riwayat Multi-Minggu**: Mengekstrak tren kehadiran mingguan, distribusi hari, dan mata pelajaran tertentu.
* **Deteksi Pola Perilaku**:
  * *Senin Syndrome* (kecenderungan alpa setiap awal pekan pasca-libur).
  * *Gradual Decline* (penurunan kehadiran bertahap dari minggu ke minggu).
  * *Alpa Berturut-turut* (peringatan kritis $\ge 3$ sesi tanpa keterangan).
  * *Penghindaran Mata Pelajaran Tertentu*.
* **Rekomendasi Intervensi**: Rencana tindakan spesifik terpisah untuk Guru BK (pendekatan konseling psikologis) dan Wali Kelas (dialog motivasi).

### 3. 💬 Chatbot Asisten AI Akademik
* Widget chatbot interaktif di dashboard guru untuk menjawab pertanyaan seputar kehadiran, keaktifan, materi, dan nilai siswa.
* Natural language query dengan bearer token authentication.
* Dilengkapi *guardrails* akademik ketat yang menolak pertanyaan di luar topik sekolah (hiburan, resep, politik, dll.) dengan santun.
* Responsive positioning (bottom-right desktop, above bottom nav mobile).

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
| **Frontend** | Bootstrap 5.3.2 & Vanilla JS | Antarmuka responsif tanpa beban framework berat |
| **Camera** | Native Camera API | getUserMedia untuk capture foto langsung dari device |

### 🎨 UX & Accessibility Features
* **Responsiveness**: Mobile-first design dengan breakpoint 992px, sidebar collapsible desktop, overlay mobile, bottom navigation bar
* **Accessibility**: Skip links, ARIA labels lengkap, ARIA live regions, keyboard navigation (Escape to close), focus management, screen reader friendly
* **Performance**: Request caching, debounced clock updates (15s), lazy loading views, minimal re-renders
* **Offline Handling**: Unsaved changes warning, error toast notifications, fallback empty states, loading skeletons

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

## 📡 API Endpoints

### Portal Guru (`/api/guru`)

| Endpoint | Method | Auth | Fungsi |
|----------|--------|------|--------|
| `/kelas` | GET | ✓ | Ambil semua kelas (prioritas kelas assigned guru) |
| `/workspace` | GET | ✓ | Dashboard ringkasan kerja hari ini (metrics, jadwal, progres, reminders, activity) |
| `/settings` | GET | ✓ | Settings guru (jam_mulai, nama, nip, mapel, foto) |
| `/kelas/:kelasId/siswa` | GET | ✓ | Daftar siswa aktif per kelas |
| `/absen` | POST | ✓ | Submit absensi + jurnal (atomic transaction, Socket.io broadcast) |
| `/riwayat` | GET | ✓ | Riwayat 50 jurnal terakhir dengan status masuk (tepat waktu/terlambat) |
| `/nilai` | POST | ✓ | Submit nilai siswa batch (validasi 0-100, skip empty values) |
| `/riwayat-nilai` | GET | ✓ | Riwayat nilai terbaru dengan info siswa, kelas, mata pelajaran |
| `/export-nilai` | GET | ✓ | Export nilai ke Excel (harian/bulanan, styling ExcelJS) |
| `/jurnal/preview-analisis` | POST | ✓ | 🆕 Preview kekayaan jurnal real-time (scoring 1-10 + tips) |
| `/jurnal/:id/analisis` | GET | ✓ | 🆕 Ambil analisis AI jurnal (JIM v1.0, cached/generate) |
| `/jurnal/:id/analisis` | POST | ✓ | 🆕 Analisis ulang jurnal (force regenerate) |

### Portal Admin (`/api/admin`)
Endpoints untuk CRUD data master, monitoring real-time, WhatsApp gateway, dan insight kurikulum.

### Portal Orang Tua (`/api/ortu`)
Endpoints untuk dashboard orang tua dan riwayat kehadiran siswa berdasarkan NIS.

### Chatbot (`/api/chatbot`)
* `POST /ask` - Natural language query untuk data akademik dengan bearer token auth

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

> **Catatan:** Nilai di bawah ini hanya contoh. Isi dengan kredensial milik Anda sendiri
> dan jangan pernah commit file `.env` yang berisi data asli ke repositori.

```dotenv
PORT=3000

# Database (sesuaikan dengan server MySQL Anda)
DB_HOST=<host_database>
DB_USER=<user_database>
DB_PASSWORD=<password_database>
DB_NAME=<nama_database>

# JWT (gunakan string acak yang panjang dan rahasia)
JWT_SECRET=<jwt_secret_anda>

# Google Gemini AI
GEMINI_API_KEY=<gemini_api_key_anda>
GEMINI_MODEL=gemini-3.5-flash-lite
```

### 4. Setup Database & Migrasi

Buat database sesuai `DB_NAME` yang Anda isi di `.env`, lalu impor skema dasar:
```bash
# Impor skema tabel awal (ganti <user_database> dan <nama_database> sesuai .env)
mysql -u <user_database> -p <nama_database> < absen_digital.sql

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
# Menguji:
# - Penilaian kekayaan deterministik (Lapis 1) dengan berbagai input
# - Pemetaan mode adaptif (Lapis 2): Mode A/B/C sesuai skor
# - Validasi skema JSON output untuk semua mode
# - Guardrail anonimisasi nama siswa
# - Generator fallback deterministik tanpa Gemini API
# - Saran suasana kelas seru (Mode A) untuk kelas mengantuk/ramai/pasif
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
