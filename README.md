# ADINDA - Absensi Digital, Informasi Nilai, & Dokumentasi Agenda

**Sistem Administrasi Digital, Kehadiran Siswa, Informasi Nilai, Agenda Guru, dan Kecerdasan Buatan (AI Pedagogik & BK) untuk SMK/SMA**

[Fitur Unggulan](#-fitur-unggulan) • [Kecerdasan Buatan (AI)](#-fitur-kecerdasan-buatan-ai) • [Arsitektur & Diagram](#️-arsitektur--diagram-alur) • [Tech Stack](#️-tech-stack) • [Database Schema](#-database-schema) • [Instalasi](#-instalasi) • [Pengujian](#-pengujian-otomatis-test-suite) • [Akun Default](#-akun-default)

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
* **Chatbot Portal Orang Tua** - Mode publik terbatas: kehadiran saja setelah siswa ditemukan
* **AI Reliability** - Cron & trigger WA admin memakai fallback chain, timeout, dan cooldown model
* **Admin yang Mengajar** - Satu akun `admin` dapat diberi penugasan `guru_kelas`, membuka Panel Guru, dan mengisi absensi tanpa menduplikasi akun. Akses kelas mengikuti penugasan `guru_kelas` miliknya.
* **NIP Opsional** - Guru non-PNS dapat dibuat tanpa NIP; nilai kosong disimpan sebagai `NULL` dan tetap unik bila diisi.
* **Import Guru Lebih Akurat** - Import mencocokkan akun berdasarkan NIP lalu username agar penugasan menempel ke akun admin/guru yang sudah ada.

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
* **Akses Admin yang Mengajar**: Admin yang memiliki penugasan `guru_kelas` dapat membuka Panel Guru dan mengisi absensi/nilai seperti guru. Kelas yang terlihat dan dapat diakses hanya kelas dari penugasannya.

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
* **Bearer Token Authentication**: Terintegrasi penuh dengan sistem autentikasi JWT untuk guru/admin.
* **Mode Publik Terbatas (Portal Orang Tua)**: Tanpa token, chatbot hanya menjawab kehadiran untuk siswa yang sedang dicari; nilai dan catatan guru ditolak.
* **Chat Bubbles dengan Formatting**: Message bubbles user/AI dengan HTML formatting untuk emphasis.
* **Loading State & Error Handling**: Indikator loading saat request API dan fallback message jika error.

### 🛠️ Dashboard Admin & Kurikulum
* **Monitoring Absensi Real-Time**: Pemantauan langsung KBM yang sedang berlangsung melalui WebSocket (Socket.io) dengan peringatan suara (*Text-to-Speech*) otomatis jika guru terlambat masuk kelas.
* **Insight Jurnal Kurikulum (JIM Overview)**: Rangkuman pedagogik sekolah untuk membaca tren kualitas jurnal, hambatan belajar siswa, aktivitas KBM dominan, dan rekomendasi kebijakan kurikulum tanpa membaca ratusan jurnal secara manual.
* **Manajemen Data Master Terpadu**: CRUD Kelas, Siswa, Guru, Jurusan, Mata Pelajaran, dan penetapan jadwal `Guru-Kelas` dengan jam wajib masuk per kelas. NIP guru bersifat opsional untuk non-PNS.
* **Admin yang Mengajar**: Beri penugasan kelas pada akun admin yang juga mengajar lewat Master Data. Menu **Panel Guru** akan muncul di halaman admin dan akses kelas mengikuti penugasan `guru_kelas` tersebut.
* **Import Excel**: Import guru mencocokkan akun berdasarkan NIP lalu username, sehingga penugasan kelas menempel ke akun admin/guru yang sudah ada tanpa membuat akun duplikat. Template guru memakai kolom `NIP (Opsional)`.
* **WhatsApp Gateway Management**: Monitor koneksi WhatsApp Web, QR code scanner, trigger rekap manual, dan antrean pengiriman pesan.
* **Export Rekap Kehadiran**: Unduh laporan kehadiran dalam format Excel dengan filter tanggal dan kelas.

### 👨‍👩‍👦 Portal Publik & Orang Tua
* **Cek Kehadiran Mandiri**: Pencarian riwayat kehadiran siswa berdasarkan NIS (pencarian publik ala PDDIKTI: NIS exact, data minimal, rate limit ketat).
* **Dashboard Orang Tua**: Tampilan riwayat kehadiran harian siswa, mata pelajaran yang dipelajari, dan status kehadiran.
* **Chatbot Publik Terbatas**: Setelah siswa ditemukan, orang tua dapat menanyakan kehadiran, izin, sakit, alpa, dan keterlambatan tanpa login. Nilai dan catatan guru tidak dibuka di mode publik.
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
* **Gemini Model Fallback Chain**: `GEMINI_MODEL` (jika diisi) → `gemini-flash-lite-latest` → `gemini-2.5-flash-lite` → `gemini-2.5-flash` → `gemini-1.5-flash` (model yang gagal masuk cooldown 3–15 menit)
* **Generator Fallback Deterministik**: Jika kuota API Gemini habis atau offline, sistem tetap 100% fungsional menghasilkan struktur JSON analisis yang valid berbasis rule-based.
* **Cache Mechanism**: Analisis disimpan di kolom `Jurnal.ai_analisis` (JSON field) untuk efisiensi token usage.

### 2. 🛡️ Deteksi Pola Ketidakhadiran Siswa (AI BK & Wali Kelas)
> **Catatan**: Tersedia di panel guru (`POST /api/guru/kelas/:kelasId/analisis`) dan panel rekap admin (`GET /api/rekap/pola-absen/analisis-kelas/:kelasId`).

* **Analisis Riwayat Multi-Minggu**: Mengekstrak tren kehadiran mingguan, distribusi hari, dan mata pelajaran tertentu.
* **Deteksi Pola Perilaku**:
  * *Senin Syndrome* (kecenderungan alpa setiap awal pekan pasca-libur).
  * *Gradual Decline* (penurunan kehadiran bertahap dari minggu ke minggu).
  * *Alpa Berturut-turut* (peringatan kritis $\ge 3$ sesi tanpa keterangan).
  * *Penghindaran Mata Pelajaran Tertentu*.
* **Rekomendasi Intervensi**: Rencana tindakan spesifik terpisah untuk Guru BK (pendekatan konseling psikologis) dan Wali Kelas (dialog motivasi).

### 3. 💬 Chatbot Asisten AI Akademik
* Widget chatbot interaktif di dashboard guru untuk menjawab pertanyaan seputar kehadiran, keaktifan, materi, dan nilai siswa.
* Natural language query dengan bearer token authentication untuk guru/admin.
* **Mode publik terbatas** di portal orang tua: tanpa login, wajib menyertakan `student_token` bertanda tangan dari hasil pencarian NIS dan hanya menjawab kehadiran/kedisiplinan; nilai dan catatan guru ditolak.
* Dilengkapi *guardrails* akademik ketat yang menolak pertanyaan di luar topik sekolah (hiburan, resep, politik, dll.) dengan santun.
* Responsive positioning (bottom-right desktop, above bottom nav mobile).

### 4. 📲 Notifikasi WhatsApp Otomatis
* **Rekap Harian Jam 14:00 WIB**: Menggunakan Node-Cron untuk otomatis merangkum ketidakhadiran siswa dan mengirimkan pesan santun ke nomor WhatsApp orang tua.
* **Warning 75% Kehadiran**: Peringatan dini bulanan untuk siswa yang tingkat kehadirannya di bawah ambang batas kelulusan.

---

## 🗺️ Arsitektur & Diagram Alur

Diagram di bawah merangkum alur berdasarkan kode aktual (`backend/app.js`, `backend/server.js`,
`backend/routes/*`, `backend/utils/*`, `backend/models/*`, `backend/socket/*`, dan `frontend/public/*`),
termasuk ERD, alur submit absensi, dan catatan implementasi.

### 1. Alur Keseluruhan Aplikasi

```mermaid
flowchart TB
    subgraph CLIENT["Browser"]
        LOGIN["login.html"]
        ADMINP["admin.html"]
        MASTER["admin-master-data.html"]
        REKAP["admin-rekap.html"]
        WAPAGE["admin-whatsapp.html"]
        GURUP["guru.html + guru-workspace.js<br/>guru / admin yang mengajar"]
        ORTUP["ortu.html (publik)"]
    end

    subgraph API["Express API"]
        AUTH["/api/auth"]
        GURU["/api/guru"]
        ADMIN["/api/admin"]
        MD["/api/master-data"]
        IMP["/api/import<br/>cocok NIP lalu username"]
        RK["/api/rekap"]
        PUB["/api/public"]
        ORTU["/api/ortu"]
        BOT["/api/chatbot"]
    end

    subgraph CORE["Layanan Inti"]
        JWT["authMiddleware + adminOnly<br/>JWT 24 jam + role"]
        SEQ["Sequelize ORM"]
        SIO["Socket.io<br/>room admin / guru / orang_tua"]
        WA["WhatsApp Gateway<br/>whatsapp-web.js + antrean"]
        CRON["node-cron 14:00 WIB"]
        AI["generateGeminiText<br/>fallback model + timeout + cache"]
        JIM["JIM v1.0"]
        PAT["Attendance Pattern AI"]
        CTX["Academic Context"]
    end

    DB[("MySQL")]
    GEM["Google Gemini API"]
    WAME["WhatsApp Web"]

    LOGIN -->|"POST /api/auth/login/guru"| AUTH
    AUTH --> JWT
    JWT -->|"role = admin"| ADMINP
    JWT -->|"role = guru"| GURUP
    ORTUP -->|"pencarian NIS"| PUB
    ORTUP -->|"chatbot publik terbatas"| BOT
    ORTUP -->|"token ortu"| ORTU
    GURUP --> GURU
    GURUP --> BOT
    GURUP -.->|"join-role guru"| SIO
    ADMINP --> ADMIN
    ADMINP --> BOT
    ADMINP -.->|"join-role admin"| SIO
    ADMINP --> MASTER
    ADMINP --> REKAP
    ADMINP --> WAPAGE
    ADMINP -->|"jika punya penugasan guru_kelas"| GURUP
    MASTER --> MD
    MASTER -->|"import Excel"| IMP
    REKAP --> RK
    WAPAGE --> ADMIN

    AUTH --> SEQ
    GURU --> SEQ
    ADMIN --> SEQ
    MD --> SEQ
    IMP --> SEQ
    RK --> SEQ
    PUB --> SEQ
    ORTU --> SEQ
    BOT --> SEQ
    SEQ --> DB

    GURU --> JIM
    ADMIN --> JIM
    GURU --> PAT
    RK --> PAT
    BOT --> CTX
    JIM --> AI
    PAT --> AI
    CTX --> AI
    CRON --> PAT
    CRON --> AI
    AI --> GEM

    GURU -->|"emit new-absen"| SIO
    SIO -->|"notifikasi realtime"| ADMINP
    GURU --> WA
    RK --> WA
    ADMIN --> WA
    CRON --> WA
    WA --> WAME
    WA --> DB
```

### 2. Alur per Peran

| Peran | Halaman | Alur utama |
| :--- | :--- | :--- |
| **Admin** | `admin.html`, `admin-master-data.html`, `admin-rekap.html`, `admin-whatsapp.html`, `guru.html` (jika memiliki penugasan mengajar) | Login → monitoring realtime (Socket.io) → CRUD master data / import Excel → rekap harian & bulanan → insight JIM kurikulum → kelola gateway WhatsApp → Panel Guru untuk admin yang mengajar |
| **Guru** | `guru.html` + `guru-workspace.js` | Login → workspace (jadwal, progres, reminder) → absensi + jurnal (+ foto kamera) → preview & analisis JIM → input/rekap/export nilai → analisis siswa berisiko + kirim WA |
| **Orang tua / publik** | `ortu.html` | Cari siswa via NIS/nama → lihat statistik & riwayat kehadiran bulan ini → chatbot publik terbatas (kehadiran saja) |
| **Sistem** | `cron.js`, `whatsapp.js` | Setiap 14:00 rekap ketidakhadiran + deteksi pola → antrean WhatsApp → log pengiriman |

> Admin yang juga mengajar memakai satu akun dengan role `admin` dan penugasan `guru_kelas`. Admin tersebut dapat membuka `guru.html`, tetapi hanya kelas dari penugasannya yang terlihat dan boleh diakses. Import guru mencocokkan akun berdasarkan NIP lalu username agar penugasan menempel ke akun yang sudah ada. NIP bersifat opsional untuk guru non-PNS.

#### Alur Submit Absensi Guru (sequence)

```mermaid
sequenceDiagram
    autonumber
    participant G as Guru / Admin yang mengajar (guru.html)
    participant API as /api/guru
    participant DB as MySQL
    participant IO as Socket.io
    participant AD as Admin (admin.html)

    G->>API: GET /workspace (Bearer JWT)
    API->>DB: guru, guru_kelas, jurnal, absensi, nilai
    DB-->>API: data
    API-->>G: stats, jadwal, progres, reminder, aktivitas
    G->>API: GET /kelas/:id/siswa
    API->>DB: cek GuruKelas + siswa aktif (admin wajib punya penugasan)
    API-->>G: daftar siswa
    G->>API: POST /jurnal/preview-analisis (opsional)
    API-->>G: skor kekayaan 1-10 + tips
    G->>API: POST /absen { kelas_id, siswa_list, jurnal_data }
    API->>DB: BEGIN transaction
    API->>DB: INSERT jurnal (status_masuk, menit_keterlambatan)
    API->>DB: INSERT absensi per siswa
    API->>DB: COMMIT
    API->>IO: emit "new-absen" ke room admin
    IO-->>AD: notifikasi realtime
    API-->>G: success + jurnal_id
```

### 3. Peta Modul AI

```mermaid
flowchart LR
    subgraph INPUT["Sumber Data"]
        J["Jurnal KBM<br/>materi + catatan + absensi"]
        A["Riwayat absensi<br/>4–12 minggu"]
        Q["Pertanyaan pengguna"]
        N["Absensi harian<br/>untuk WA"]
    end

    subgraph ENGINE["Mesin AI ADINDA"]
        JIM["JIM v1.0<br/>adaptive prompting"]
        PAT["Attendance Pattern<br/>heuristik + Gemini"]
        CTX["Academic Context<br/>resolver siswa + konteks"]
        WAG["WA Message Writer<br/>prompt + fallback template"]
        CLI["aiClient<br/>generateGeminiText"]
    end

    subgraph OUT["Output"]
        O1["Analisis pedagogik JSON<br/>+ saran suasana kelas"]
        O2["Tingkat risiko, pola,<br/>rekomendasi BK dan wali kelas"]
        O3["Jawaban natural<br/>akademik"]
        O4["Pesan WhatsApp<br/>untuk orang tua"]
    end

    GEM["Google Gemini API<br/>model fallback chain"]
    FB["Fallback deterministik<br/>berbasis aturan"]

    J --> JIM --> O1
    A --> PAT --> O2
    Q --> CTX --> O3
    N --> WAG --> O4
    JIM --> CLI
    PAT --> CLI
    CTX --> CLI
    WAG --> CLI
    CLI --> GEM
    CLI -.->|"gagal / kuota habis"| FB
    FB --> O1
    FB --> O2
    FB --> O3
    FB --> O4
```

### 4. Alur AI — ADINDA JIM v1.0 (Analisis Jurnal)

```mermaid
flowchart TD
    A["Guru mengisi materi + catatan kondisi kelas"] --> B{"Endpoint"}
    B -->|"POST /jurnal/preview-analisis"| C["evaluateJournalRichness"]
    B -->|"GET/POST /jurnal/:id/analisis"| D["Muat jurnal + absensi + nama siswa"]

    C --> C1["Lapis 1 — Skor kekayaan 1–10<br/>A. panjang catatan 0–4<br/>B. kata kunci kondisi 0–3<br/>C. tindak lanjut 0–2<br/>D. respons siswa 0–1"]
    C1 --> C2["Level: rendah / sedang / tinggi"]
    C2 --> C3["Tips instan dikirim ke UI<br/>(tanpa memanggil Gemini)"]

    D --> E["Lapis 1 — evaluateJournalRichness"]
    E --> F["Lapis 2 — pilih mode adaptif"]
    F --> F1["Skor 1–3 → Mode A<br/>Pemandu Refleksi"]
    F --> F2["Skor 4–6 → Mode B<br/>Analisis Terbatas"]
    F --> F3["Skor 7–10 → Mode C<br/>Analisis Substantif"]

    F1 --> G["Anonimisasi nama siswa"]
    F2 --> G
    F3 --> G

    G --> H{"Cache memori<br/>10 menit?"}
    H -->|"ya"| I["Kembalikan hasil cache"]
    H -->|"tidak"| J["Susun user prompt + SYSTEM_PROMPT_JIM"]
    J --> K["generateGeminiText<br/>timeout 10 s, temperature 0.25<br/>fallback chain + cooldown model"]
    K --> L{"JSON valid?"}
    L -->|"ya"| M["extractAndValidateJson<br/>+ ensureModeASuggestions"]
    L -->|"tidak / error / kuota habis"| N["generateFallbackAnalysis<br/>deterministik berbasis aturan"]
    M --> O["Simpan ke jurnal.ai_analisis<br/>+ cache memori"]
    N --> O
    O --> P["Modal Cermin Reflektif di UI guru/admin"]

    subgraph GUARD["Guardrail"]
        G1["Tidak menghakimi guru"]
        G2["Klaim harus berbasis kutipan"]
        G3["Label perlu_validasi untuk inferensi"]
        G4["Anonimisasi nama siswa"]
        G5["Mode lebih rendah bila ragu"]
    end

    subgraph ADMIN["Agregasi kurikulum"]
        R1["GET /api/admin/jurnal-pedagogik/overview"] --> R2["aggregateCurriculumInsights"]
        R2 --> R3["Distribusi level, rata-rata skor,<br/>kata kunci dominan, rekomendasi"]
    end
```

**Catatan implementasi**

- Skor kekayaan dihitung **deterministik di backend** (bukan oleh AI), lalu AI hanya memilih dan mengisi mode yang sesuai.
- `aiClient` mencoba model berurutan: model terakhir yang berhasil → `GEMINI_MODEL` dari `.env` → `gemini-flash-lite-latest` → `gemini-2.5-flash-lite` → `gemini-2.5-flash` → `gemini-1.5-flash`. Model yang error masuk cooldown 3 menit (15 menit untuk error 404/unsupported).
- Mode A selalu dipastikan memiliki `saran_suasana_kelas` lewat `ensureModeASuggestions`, termasuk untuk hasil lama yang tersimpan di database.

### 5. Alur AI — Deteksi Pola Ketidakhadiran

```mermaid
flowchart TD
    A["GET /api/guru/kelas/:id/analisis<br/>atau /api/rekap/pola-absen/analisis-kelas/:id"] --> B{"Cache kelas<br/>2 menit?"}
    B -->|"ya"| B1["Kembalikan hasil cache"]
    B -->|"tidak"| C["Ambil kelas + siswa aktif"]
    C --> D["1 batch query absensi<br/>N minggu (1–12, default 4)"]
    D --> E["calculateAttendanceStatistics per siswa"]
    E --> E1["Distribusi per hari"]
    E --> E2["Tren mingguan + persentase"]
    E --> E3["Distribusi per mapel"]
    E --> E4["Streak alpa maksimum / terakhir"]

    E1 --> F["detectHeuristicPatterns"]
    E2 --> F
    E3 --> F
    E4 --> F

    F --> F1["Senin Syndrome"]
    F --> F2["Gradual Decline"]
    F --> F3["Alpa ≥ 3 kali berturut"]
    F --> F4["Menghindari mapel tertentu"]
    F --> F5["Kehadiran di bawah 75%"]
    F1 --> G["Risk score 0–100 + level"]
    F2 --> G
    F3 --> G
    F4 --> G
    F5 --> G

    G --> H{"Level TINGGI / SEDANG?"}
    H -->|"tidak"| I["generateHeuristicAnalysisResponse"]
    H -->|"ya"| J["Kandidat Gemini<br/>maks 6 (atau semua jika ai=full)<br/>concurrency 3"]
    J --> K["analyzeAttendanceWithGemini<br/>prompt JSON ketat"]
    K --> L{"JSON valid?"}
    L -->|"ya"| M["Hasil Gemini"]
    L -->|"tidak"| I
    M --> N["Gabungkan hasil semua siswa"]
    I --> N
    N --> O["Urutkan: TINGGI → SEDANG → RENDAH → AMAN"]
    O --> P["Ringkasan kelas + daftar siswa<br/>+ rekomendasi BK dan wali kelas<br/>+ draft pesan ortu"]
    P --> Q["UI panel guru / admin rekap"]
    P --> R["POST kirim-wa / kirim-wa-massal"]
```

### 6. Alur AI — Chatbot Asisten Akademik

```mermaid
flowchart TD
    A["POST /api/chatbot/ask"] --> B["optionalAuth<br/>token valid? "]
    B -->|"tidak ada token"| PUB["Mode publik terbatas<br/>wajib student_token dari pencarian NIS"]
    PUB --> PUB1["Tolak pertanyaan nilai / catatan guru"]
    PUB1 --> PUB2["Ambil absensi 30 hari<br/>hitung hadir/izin/sakit/alpa/terlambat"]
    PUB2 --> PUB3["Gemini dengan PUBLIC_SYSTEM_PROMPT"]
    PUB3 --> PUB4["Fallback deterministik kehadiran"]
    PUB4 --> OUT["Kirim respons"]

    B -->|"token valid"| C["Validasi pesan"]
    C --> D{"Pertanyaan non-akademik?"}
    D -->|"ya"| D1["Tolak dengan kalimat baku"]
    D -->|"tidak"| E{"Sapaan murni?"}
    E -->|"ya"| E1["Sapaan + menu opsi<br/>sesuai peran"]
    E -->|"tidak"| F["Resolusi siswa dari pesan / siswa_id"]

    F --> G{"Siswa ditemukan?"}
    G -->|"ambigu / saran"| G1["Tampilkan kandidat nama"]
    G -->|"tidak ada akses"| G2["Tolak + tawarkan siswa lain"]
    G -->|"tidak ditemukan"| G3["Minta nama siswa"]
    G -->|"ya"| H["Verifikasi akses per peran<br/>admin / guru / ortu"]

    H --> I{"Query spesifik?"}
    I -->|"tidak, hanya nama"| I1["Tampilkan menu data siswa"]
    I -->|"ya"| J{"Cache respons 45 detik?"}
    J -->|"ya"| J1["Kembalikan cache"]
    J -->|"tidak"| K["Ambil aktivitas 7 hari + nilai<br/>(cache 30 detik)"]
    K --> L["buildAcademicContext"]
    L --> M["ACADEMIC_SYSTEM_PROMPT + konteks + pertanyaan"]
    M --> N["generateGeminiText<br/>timeout 6 s, temperature 0.3, maks 700 token"]
    N --> O{"Berhasil?"}
    O -->|"ya"| P["Jawaban Gemini"]
    O -->|"tidak"| Q["buildDeterministicAcademicReply<br/>ringkasan dari data DB"]
    P --> OUT
    Q --> OUT
```

**Khusus guru/admin:** ada jalur cepat `handleGuruClassOverviewQuery` untuk pertanyaan seperti
“siapa siswa berisiko di kelas saya?” — menghitung 4 minggu terakhir langsung dari DB tanpa Gemini.

### 7. Alur Notifikasi WhatsApp

```mermaid
sequenceDiagram
    autonumber
    participant CRON as node-cron 14:00 / Admin trigger
    participant DB as MySQL
    participant PAT as attendancePatternAI
    participant AI as Gemini (prompt WA)
    participant Q as Antrean pesan
    participant WA as whatsapp-web.js
    participant LOG as log_notifikasi

    CRON->>DB: Ambil absensi hari ini (status bukan hadir)
    DB-->>CRON: Siswa + mapel + no_hp_ortu
    loop Setiap siswa
        CRON->>PAT: getStudentAttendanceData(4 minggu)
        PAT-->>CRON: Statistik + pola heuristik
        CRON->>AI: Prompt rekap + info pola
        alt Gemini berhasil
            AI-->>CRON: Pesan natural
        else Gagal / tanpa API key
            CRON->>CRON: Template fallback
        end
        CRON->>Q: sendWhatsAppMessage
        Q->>LOG: status pending
        Q->>WA: Kirim pesan
        WA-->>LOG: sent / delivered / read
    end
```

### 8. Perbaikan yang Sudah Diterapkan

Temuan pemeriksaan kode sudah diperbaiki tanpa mengubah alur fitur:

1. **`backend/routes/orangTua.js` dipasang di `app.js`** (`/api/ortu`) dan dilindungi `authMiddleware` + `ortuOnly`.
2. **Chatbot portal orang tua kini punya mode publik terbatas.** Tanpa token, `POST /api/chatbot/ask` wajib menyertakan `student_token` bertanda tangan dari hasil pencarian NIS dan hanya menjawab kehadiran; nilai, catatan guru, dan data siswa lain ditolak. Dengan token, alur lama tetap sama.
3. **`rekap.js` → `GET /per-kelas/:kelas_id` memakai `kelas.Siswas`**, sesuai asosiasi Sequelize.
4. **`import.js` hanya mengekspor router sekali.**
5. **`cron.js` dan `POST /api/admin/notifikasi/trigger` memakai `generateGeminiText`** dari `aiClient.js`, sehingga ikut fallback chain, timeout, dan cooldown model.
6. **Enum `absensi.status` mendukung `sakit`** (`hadir / izin / sakit / tanpa_ket`) di model, migrasi startup, dan skema SQL.
7. **README disinkronkan** dengan implementasi analisis pola absensi dan rantai model Gemini.
8. **Typo `siswa.Kela` dihapus** di `attendancePatternAI.js`, `publicSearch.js`, dan `academicContext.js`.
9. **`publicSearch` mengembalikan `student_token` bertanda tangan** agar widget chatbot publik dapat mengakses data kehadiran tanpa membuka `siswa_id` bebas.
10. **`auth.js` menerima role `ortu` maupun `orang_tua`** untuk endpoint profil.
11. **Admin yang mengajar memakai satu akun `admin`** dengan penugasan `guru_kelas`; akses kelas mengikuti penugasan (tanpa fallback semua kelas), menu Panel Guru muncul jika ada penugasan, dan import mencocokkan akun berdasarkan NIP lalu username. NIP juga dibuat opsional (`NULL`) untuk guru non-PNS.

---

## 🛠️ Tech Stack

| Komponen | Teknologi | Keterangan |
| :--- | :--- | :--- |
| **Runtime** | Node.js (v18+) | Platform eksekusi JavaScript |
| **Framework** | Express.js (v5) | RESTful API dan routing |
| **Database** | MySQL / MariaDB | Relational Database Management System |
| **ORM** | Sequelize (v6) | Pemodelan data relasional dan query builder |
| **Realtime** | Socket.io (v4) | Notifikasi keterlambatan dan absensi real-time |
| **Kecerdasan Buatan** | Google Gemini AI | `@google/generative-ai` (Gemini 2.5 Flash / Flash Lite, fallback chain) |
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
│ nama, nip (opt) │       │ nama, tingkat   │       │ nama            │
│ mapel, role     │       │ jurusan_id (FK)─┼───────┤ singkatan       │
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

> `Guru.nip` bersifat opsional (`NULL`) untuk guru non-PNS dan tetap unik jika diisi. `Guru.role` membedakan `guru` dan `admin`; admin yang juga mengajar memakai baris `guru` yang sama dengan penugasan kelas di `guru_kelas`.

### ERD Ringkas

```mermaid
erDiagram
    JURUSAN ||--o{ KELAS : memiliki
    KELAS ||--o{ SISWA : berisi
    KELAS ||--o{ JURNAL : "KBM di"
    GURU ||--o{ JURNAL : menulis
    GURU ||--o{ GURU_KELAS : ditugaskan
    KELAS ||--o{ GURU_KELAS : diajar
    JURNAL ||--o{ ABSENSI : mencatat
    SISWA ||--o{ ABSENSI : memiliki
    GURU ||--o{ NILAI : memberi
    SISWA ||--o{ NILAI : menerima
    KELAS ||--o{ NILAI : terkait
    SISWA }o--o{ ORANG_TUA : "wali"
    SISWA ||--o{ LOG_NOTIFIKASI : menerima

    GURU {
        int id PK
        string username
        string password
        string nama
        string nip "nullable, unik"
        string mapel
        time jam_mulai
        enum role "guru / admin"
        string foto
    }
    KELAS {
        int id PK
        string nama
        string tingkat
        string tahun_ajaran
        int jurusan_id FK
    }
    SISWA {
        int id PK
        string nis
        string nama
        string kelamin
        string status
        int kelas_id FK
        string no_hp_ortu
        string nama_ortu
    }
    JURNAL {
        int id PK
        int guru_id FK
        int kelas_id FK
        datetime tanggal
        time jam_mulai
        time jam_selesai
        string mata_pelajaran
        text materi
        text catatan
        longtext foto_kegiatan
        enum status_masuk
        int menit_keterlambatan
        longtext ai_analisis
    }
    ABSENSI {
        int id PK
        int jurnal_id FK
        int siswa_id FK
        enum status
        text keterangan
    }
    NILAI {
        int id PK
        int guru_id FK
        int kelas_id FK
        int siswa_id FK
        float nilai
        string keterangan
        string mata_pelajaran
        datetime tanggal
    }
    GURU_KELAS {
        int id PK
        int guru_id FK
        int kelas_id FK
        string mata_pelajaran
        time jam_mulai
    }
    LOG_NOTIFIKASI {
        int id PK
        text pesan
        string no_tujuan
        string status
        string keterangan
        int siswa_id FK
    }
```

---

## 📡 API Endpoints

### Portal Guru (`/api/guru`)

| Endpoint | Method | Auth | Fungsi |
|----------|--------|------|--------|
| `/kelas` | GET | ✓ | Ambil daftar kelas (guru: prioritas kelas yang ditugaskan; admin: hanya kelas dari penugasan `guru_kelas`) |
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
| `/kelas/:kelasId/analisis` | GET | ✓ | 🆕 Analisis pola ketidakhadiran siswa (AI BK/wali kelas) |
| `/whatsapp/status` | GET | ✓ | Status koneksi WhatsApp gateway |
| `/pola-absen/kirim-wa` | POST | ✓ | Kirim WA peringatan pola untuk satu siswa |
| `/kelas/:kelasId/kirim-wa-massal` | POST | ✓ | Kirim WA massal untuk siswa berisiko di kelas |

> Untuk role `admin`, `/kelas` dan `/workspace` hanya memuat kelas dari penugasan `guru_kelas` miliknya. Admin tanpa penugasan mendapat daftar kosong dan akses ke data kelas ditolak (`403`). Guru tanpa penugasan tetap memakai fallback seluruh kelas.

### Rekap & Pola Absensi (`/api/rekap`)

| Endpoint | Method | Auth | Fungsi |
|----------|--------|------|--------|
| `/harian` | GET | ✓ | Rekap kehadiran harian |
| `/bulanan` | GET | ✓ | Rekap kehadiran bulanan |
| `/per-kelas/:kelas_id` | GET | ✓ | Rekap detail semua siswa dalam satu kelas |
| `/export/excel` | GET | ✓ | Export rekap harian ke Excel |
| `/export/bulanan/excel` | GET | ✓ | Export rekap bulanan ke Excel |
| `/menyeluruh` | GET | ✓ | Rekap menyeluruh seluruh kelas |
| `/filter-options` | GET | ✓ | Opsi filter kelas/jurusan |
| `/pola-absen/analisis-siswa/:siswa_id` | GET | ✓ | Analisis pola ketidakhadiran per siswa |
| `/pola-absen/analisis-kelas/:kelas_id` | GET | ✓ | Analisis pola ketidakhadiran per kelas |
| `/pola-absen/kirim-wa` | POST | ✓ | Kirim WA peringatan pola |
| `/peringatan-dini/bulanan` | POST | ✓ | Peringatan dini kehadiran < 75% |

### Portal Admin (`/api/admin`)
Endpoints untuk CRUD data master, monitoring real-time, WhatsApp gateway, dan insight kurikulum.

### Import Excel (`/api/import`)
| Endpoint | Method | Auth | Fungsi |
|----------|--------|------|--------|
| `/parse` | POST | Admin | Unggah file Excel/CSV dan deteksi kolom otomatis |
| `/process` | POST | Admin | Proses import dengan mapping terkonfirmasi; akun guru dicocokkan berdasarkan NIP lalu username agar penugasan menempel ke akun yang ada |
| `/template/:entityType` | GET | Admin | Unduh template Excel (`siswa`/`guru`); template guru memakai kolom `NIP (Opsional)` |
| `/cancel` | POST | Admin | Batalkan sesi import dan hapus file unggahan |

### Portal Orang Tua (`/api/ortu`)
Endpoints untuk dashboard orang tua dan riwayat kehadiran siswa. Memerlukan token dengan role `ortu` (atau `orang_tua`); portal publik memakai `/api/public/search/:nis` (NIS exact).

| Endpoint | Method | Auth | Fungsi |
|----------|--------|------|--------|
| `/anak` | GET | ✓ | Daftar anak yang diasuh |
| `/anak/:siswaId/riwayat` | GET | ✓ | Riwayat absensi anak (opsional filter tanggal) |
| `/anak/:siswaId/statistik` | GET | ✓ | Statistik kehadiran anak per bulan |

### Portal Publik (`/api/public`)
| Endpoint | Method | Auth | Fungsi |
|----------|--------|------|--------|
| `/search/:nis` | GET | – | Cari siswa berdasarkan **NIS exact** (format tervalidasi, rate limit ketat) → data minimal + `student_token` berlaku 30 menit |

### Chatbot (`/api/chatbot`)
* `POST /ask` — Natural language query. Dengan cookie sesi/bearer token: akses data akademik sesuai role. Tanpa login: mode publik terbatas, **wajib menyertakan `student_token`** hasil pencarian NIS (bukan `siswa_id` bebas), dan hanya menjawab informasi kehadiran (nilai & catatan guru tidak dibuka).

---

## 🚀 Instalasi

### 1. Prasyarat
* Node.js v20.0.0 atau lebih tinggi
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
NODE_ENV=development

# Database (sesuaikan dengan server MySQL Anda)
DB_HOST=<host_database>
DB_USER=<user_database>
DB_PASSWORD=<password_database>
DB_NAME=<nama_database>

# JWT (wajib string acak minimal 32 karakter)
JWT_SECRET=<jwt_secret_anda>

# Keamanan sesi & CORS
# COOKIE_SECURE: kosong = true di production; false hanya untuk HTTP lokal non-localhost
COOKIE_SECURE=
# TRUST_PROXY: setel 1 hanya bila di balik reverse proxy tepercaya (cloudflared/nginx)
TRUST_PROXY=false
# CORS_ORIGINS: origin cross-origin diizinkan (pisahkan koma); same-origin selalu boleh
CORS_ORIGINS=

# Google Gemini AI
GEMINI_API_KEY=<gemini_api_key_anda>
GEMINI_MODEL=gemini-2.5-flash

# Docker Compose MySQL (wajib untuk docker compose)
MYSQL_DATABASE=absen_digital
MYSQL_ROOT_PASSWORD=<password_root_kuat>
MYSQL_USER=dbabsen
MYSQL_PASSWORD=<password_db_kuat>
```

> **Keamanan:** Sesi login disimpan di cookie `httpOnly` (SameSite=Strict). Endpoint publik
> (`/api/public/search/:nis` dan chatbot mode publik) hanya menerima pencarian **NIS exact**
> dan mengembalikan data minimal; chatbot publik memerlukan token siswa bertanda tangan yang
> berlaku singkat dari hasil pencarian.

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

### 6. Menjalankan dengan Docker Compose

Pastikan `.env` sudah berisi `JWT_SECRET` acak minimal 32 karakter, kredensial database
aplikasi (`DB_*`), serta kredensial MySQL untuk container (`MYSQL_ROOT_PASSWORD`,
`MYSQL_USER`, `MYSQL_PASSWORD`). Kredensial MySQL tidak lagi di-hardcode di
`docker-compose.yml`.

```bash
# Build image aplikasi dengan perubahan terbaru
docker compose build app

# Jalankan database + aplikasi di background
docker compose up -d

# Cek status dan log
docker compose ps
docker compose logs -f app
```

Aplikasi dapat diakses di `http://localhost:3001` (port di-bind ke `127.0.0.1`; gunakan
reverse proxy seperti cloudflared/nginx untuk akses publik). Di production, sesi memakai
cookie `Secure`; untuk pengujian HTTP lokal non-localhost setel `COOKIE_SECURE=false` di `.env`.
Bila berada di balik reverse proxy tepercaya, setel `TRUST_PROXY=1`.

> Jika volume MySQL sudah pernah dibuat dengan password lama, perbarui password user
> database di dalam container/volume tersebut sebelum mengganti `MYSQL_PASSWORD`, atau
> inisialisasi ulang volume. Jangan menghapus volume yang berisi data produksi.

---

## 🧪 Pengujian Otomatis (Test Suite)

Proyek ini dilengkapi rangkaian pengujian unit dan integrasi mandiri:

```bash
# 0. Pengujian keamanan & sintaks (token siswa, cookie, CORS, seluruh JS & skrip inline HTML)
npm test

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

Password tidak lagi di-hardcode. Sebelum menjalankan `npm run seed`, atur password melalui
environment `SEED_ADMIN_PASSWORD` dan `SEED_GURU_PASSWORD` (wajib di production, minimal 8 karakter).
Di development tanpa env tersebut, seed membuat password acak yang tidak ditampilkan di log.

| Role | Username | Password | Akses Halaman |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin` | dari `SEED_ADMIN_PASSWORD` | `admin.html`, `admin-master-data.html`, `admin-rekap.html`, `admin-whatsapp.html`, dan `guru.html` bila memiliki penugasan mengajar |
| **Guru** | `sari` / `budi` / `ani` | dari `SEED_GURU_PASSWORD` | `guru.html` |
| **Publik / Ortu** | *(Tanpa Login)* | - | `ortu.html` (pencarian NIS) |

---

## 📄 Lisensi

Proyek ini dilisensikan di bawah [MIT License](LICENSE).

<p align="center">
  <strong>ADINDA</strong> • Dibuat dengan dedikasi untuk kemajuan mutu pendidikan dan administrasi sekolah digital di Indonesia 🇮🇩
</p>
