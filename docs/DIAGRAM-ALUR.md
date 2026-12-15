# ADINDA — Diagram Arsitektur & Alur Kerja

Dokumen ini merangkum alur keseluruhan aplikasi dan cara kerja modul AI berdasarkan pembacaan kode aktual
(`backend/app.js`, `backend/server.js`, `backend/routes/*`, `backend/utils/*`, `backend/models/*`,
`backend/socket/*`, dan `frontend/public/*`).

---

## 1. Arsitektur & Alur Keseluruhan Aplikasi

```mermaid
flowchart TB
    subgraph CLIENT["Klien / Browser"]
        LOGIN["login.html"]
        ADMINP["admin.html"]
        MASTER["admin-master-data.html"]
        REKAP["admin-rekap.html"]
        WAPAGE["admin-whatsapp.html"]
        GURUP["guru.html + guru-workspace.js"]
        ORTUP["ortu.html (publik, tanpa login)"]
    end

    subgraph API["Express API — backend/app.js"]
        AUTH["/api/auth"]
        GURU["/api/guru"]
        ADMIN["/api/admin"]
        MD["/api/master-data"]
        IMP["/api/import"]
        RK["/api/rekap"]
        PUB["/api/public"]
        BOT["/api/chatbot"]
        HEALTH["/api/health"]
    end

    subgraph CORE["Layanan Inti"]
        JWT["authMiddleware + adminOnly<br/>JWT 24 jam"]
        SEQ["Sequelize ORM"]
        SIO["Socket.io<br/>room admin / guru / orang_tua"]
        WA["WhatsApp Gateway<br/>whatsapp-web.js + antrean"]
        CRON["node-cron 14:00 WIB"]
        AI["aiClient.generateGeminiText<br/>fallback model + timeout + cache"]
        JIM["journalAnalystAI (JIM v1.0)"]
        PAT["attendancePatternAI"]
        CTX["academicContext"]
    end

    DB[("MySQL")]
    GEM["Google Gemini API"]
    WAME["WhatsApp Web"]

    LOGIN -->|"POST /login/guru"| AUTH
    AUTH --> JWT
    JWT -->|"role = admin"| ADMINP
    JWT -->|"role = guru"| GURUP
    ORTUP --> PUB
    ORTUP --> BOT
    GURUP --> GURU
    GURUP --> BOT
    GURUP -.->|"socket join-role"| SIO
    ADMINP --> ADMIN
    ADMINP --> BOT
    ADMINP -.->|"socket join-role = admin"| SIO
    ADMINP --> MASTER
    ADMINP --> REKAP
    ADMINP --> WAPAGE
    MASTER --> MD
    MASTER --> IMP
    REKAP --> RK
    WAPAGE --> ADMIN

    AUTH --> SEQ
    GURU --> SEQ
    ADMIN --> SEQ
    MD --> SEQ
    IMP --> SEQ
    RK --> SEQ
    PUB --> SEQ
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
    CRON --> WA
    GURU --> WA
    RK --> WA
    ADMIN --> WA
    WA --> WAME
    WA --> DB
```

### Alur per peran

| Peran | Halaman | Alur utama |
| :--- | :--- | :--- |
| Admin | `admin.html`, `admin-master-data.html`, `admin-rekap.html`, `admin-whatsapp.html` | Login → dashboard monitoring realtime (Socket.io) → CRUD master data / import Excel → rekap harian & bulanan → insight JIM kurikulum → kelola gateway WhatsApp |
| Guru | `guru.html` + `guru-workspace.js` | Login → workspace (jadwal, progres, reminder) → absensi + jurnal (+ foto kamera) → preview & analisis JIM → input/rekap/export nilai → analisis siswa berisiko + kirim WA |
| Orang tua / publik | `ortu.html` | Cari siswa via NIS/nama → lihat statistik & riwayat kehadiran bulan ini → chatbot akademik |
| Sistem | `cron.js`, `whatsapp.js` | Setiap 14:00 WIB rekap ketidakhadiran + deteksi pola → antrean WhatsApp → log pengiriman |

### Alur submit absensi guru (sequence)

```mermaid
sequenceDiagram
    autonumber
    participant G as Guru (guru.html)
    participant API as /api/guru
    participant DB as MySQL
    participant IO as Socket.io
    participant AD as Admin (admin.html)

    G->>API: GET /workspace (Bearer JWT)
    API->>DB: guru, guru_kelas, jurnal, absensi, nilai
    DB-->>API: data
    API-->>G: stats, jadwal, progres, reminder, aktivitas
    G->>API: GET /kelas/:id/siswa
    API->>DB: cek GuruKelas + siswa aktif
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

---

## 2. Peta Modul AI

```mermaid
flowchart LR
    subgraph INPUT["Sumber Data"]
        J["Jurnal KBM<br/>materi + catatan + absensi"]
        A["Riwayat absensi<br/>4–12 minggu"]
        Q["Pertanyaan pengguna<br/>chatbot"]
        N["Absensi harian<br/>untuk WA ortu"]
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

    J --> JIM --> O1
    A --> PAT --> O2
    Q --> CTX --> O3
    N --> WAG --> O4
    JIM --> CLI
    PAT --> CLI
    CTX --> CLI
    WAG --> CLI
    CLI --> GEM
    CLI -.->|"gagal / kuota habis"| FB["Fallback deterministik<br/>berbasis aturan"]
    FB --> O1
    FB --> O2
    FB --> O3
    FB --> O4
```

---

## 3. Cara Kerja AI #1 — ADINDA JIM v1.0 (Analisis Jurnal)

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

---

## 4. Cara Kerja AI #2 — Deteksi Pola Ketidakhadiran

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

---

## 5. Cara Kerja AI #3 — Chatbot Asisten Akademik

```mermaid
flowchart TD
    A["POST /api/chatbot/ask<br/>Bearer JWT"] --> B["Validasi pesan"]
    B --> C{"Pertanyaan non-akademik?"}
    C -->|"ya"| C1["Tolak dengan kalimat baku"]
    C -->|"tidak"| D{"Sapaan murni?"}
    D -->|"ya"| D1["Sapaan + menu opsi<br/>sesuai peran"]
    D -->|"tidak"| E["Resolusi siswa dari pesan / siswa_id"]

    E --> F{"Siswa ditemukan?"}
    F -->|"ambigu / saran"| F1["Tampilkan kandidat nama"]
    F -->|"tidak ada akses"| F2["Tolak + tawarkan siswa lain"]
    F -->|"tidak ditemukan"| F3["Minta nama siswa"]
    F -->|"ya"| G["Verifikasi akses per peran<br/>admin / guru / ortu"]

    G --> H{"Query spesifik?"}
    H -->|"tidak, hanya nama"| H1["Tampilkan menu data siswa"]
    H -->|"ya"| I{"Cache respons 45 detik?"}
    I -->|"ya"| I1["Kembalikan cache"]
    I -->|"tidak"| J["Ambil aktivitas 7 hari + nilai<br/>(cache 30 detik)"]
    J --> K["buildAcademicContext"]
    K --> L["ACADEMIC_SYSTEM_PROMPT + konteks + pertanyaan"]
    L --> M["generateGeminiText<br/>timeout 6 s, temperature 0.3, maks 700 token"]
    M --> N{"Berhasil?"}
    N -->|"ya"| O["Jawaban Gemini"]
    N -->|"tidak"| P["buildDeterministicAcademicReply<br/>ringkasan dari data DB"]
    O --> Q["Simpan cache + kirim respons"]
    P --> Q
```

**Khusus guru/admin:** ada jalur cepat `handleGuruClassOverviewQuery` untuk pertanyaan seperti
“siapa siswa berisiko di kelas saya?” — menghitung 4 minggu terakhir langsung dari DB tanpa Gemini.

---

## 6. Cara Kerja AI #4 — Notifikasi WhatsApp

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

    CRON->>DB: Ambil absensi hari ini status != hadir
    DB-->>CRON: daftar siswa + mapel + no_hp_ortu
    loop setiap siswa
        CRON->>PAT: getStudentAttendanceData 4 minggu
        PAT-->>CRON: statistik + pola heuristik
        CRON->>AI: prompt rekap + info pola
        alt Gemini berhasil
            AI-->>CRON: pesan natural
        else gagal / tanpa API key
            CRON->>CRON: template fallback
        end
        CRON->>Q: sendWhatsAppMessage
        Q->>LOG: catat status pending
        Q->>WA: kirim pesan
        WA-->>LOG: update sent / delivered / read
    end
```

---

## 7. Skema Data Utama (ERD ringkas)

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
        string nip
        string mapel
        time jam_mulai
        enum role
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

## 8. Perbaikan yang Sudah Diterapkan

Temuan pemeriksaan kode sudah diperbaiki tanpa mengubah alur fitur:

1. **`backend/routes/orangTua.js` dipasang di `app.js`** (`/api/ortu`) dan dilindungi `authMiddleware` + `ortuOnly`.
2. **Chatbot portal orang tua kini punya mode publik terbatas.** Tanpa token, `POST /api/chatbot/ask` wajib menyertakan `siswa_id` (dari hasil pencarian) dan hanya menjawab kehadiran; nilai, catatan guru, dan data siswa lain ditolak. Dengan token, alur lama tetap sama.
3. **`rekap.js` → `GET /per-kelas/:kelas_id` memakai `kelas.Siswas`**, sesuai asosiasi Sequelize.
4. **`import.js` hanya mengekspor router sekali.**
5. **`cron.js` dan `POST /api/admin/notifikasi/trigger` memakai `generateGeminiText`** dari `aiClient.js`, sehingga ikut fallback chain, timeout, dan cooldown model.
6. **Enum `absensi.status` mendukung `sakit`** (`hadir / izin / sakit / tanpa_ket`) di model, migrasi startup, dan skema SQL.
7. **README disinkronkan** dengan implementasi analisis pola absensi dan rantai model Gemini.
8. **Typo `siswa.Kela` dihapus** di `attendancePatternAI.js`, `publicSearch.js`, dan `academicContext.js`.
9. **`publicSearch` mengembalikan `id` siswa** agar widget chatbot publik dapat mengirim `siswa_id`.
10. **`auth.js` menerima role `ortu` maupun `orang_tua`** untuk endpoint profil.
