# 🧪 Testing Guide - Panel Guru ADINDA

## Persiapan Testing

### 1. Pastikan Server Running
```bash
cd d:\ITAMA\Garapan\absen-digital
npm start
```

Server harus berjalan di `http://localhost:3000`

### 2. Pastikan Database Terisi Test Data
Minimal harus ada:
- 1 Guru dengan kredensial login
- Minimal 2 Kelas
- Minimal 10 Siswa per kelas
- GuruKelas assignment (guru ditugaskan ke kelas)

---

## ✅ Checklist Testing Manual

### A. Authentication & Profile
- [ ] Buka `http://localhost:3000/guru.html`
- [ ] Redirect otomatis ke login jika belum login
- [ ] Login dengan kredensial guru
- [ ] Verifikasi redirect ke workspace setelah login
- [ ] Cek foto profil dan nama guru muncul di top bar
- [ ] Klik avatar, cek modal akun muncul
- [ ] Buka Edit Profil, test upload foto

**Expected**: Login sukses, foto & nama tampil, modal responsif

---

### B. Ringkasan Kerja (Workspace)
- [ ] Load workspace, cek semua section muncul:
  - [ ] Statistik (4 kartu: Kelas, Siswa, Absensi, Kehadiran)
  - [ ] Jadwal & Penugasan Mengajar Hari Ini
  - [ ] Progres Absensi, Jurnal, & Nilai
  - [ ] Pengingat & Informasi
  - [ ] Aktivitas Terbaru
  - [ ] Pemantauan Siswa Berisiko
- [ ] Verifikasi data sesuai dengan database
- [ ] Klik "Muat Ulang", pastikan data refresh
- [ ] Klik "Isi Absen & Jurnal", redirect ke view Absensi

**Expected**: Dashboard lengkap, data akurat, navigasi smooth

---

### C. Absensi & Jurnal

#### C.1. Input Absensi
- [ ] Pilih kelas dari dropdown
- [ ] Verifikasi daftar siswa muncul
- [ ] Verifikasi jam wajib masuk ditampilkan
- [ ] Test search siswa (ketik nama, cek filter real-time)
- [ ] Tandai beberapa siswa "Hadir" (tombol hijau aktif)
- [ ] Tandai beberapa siswa "Izin" (tombol kuning aktif)
- [ ] Tandai beberapa siswa "Alpha" (tombol merah aktif)
- [ ] Klik "Semua Hadir", verifikasi semua jadi hijau
- [ ] Cek live summary (H: X, I: Y, A: Z) update real-time

**Expected**: UI responsif, status tersimpan, summary akurat

#### C.2. Input Jurnal
- [ ] Isi Mata Pelajaran (required)
- [ ] Isi Materi Pembelajaran (required)
- [ ] Isi Jam Selesai (required, format HH:MM)
- [ ] Isi Catatan Refleksi (opsional, min 10 karakter untuk Mode B)
- [ ] Klik "Evaluasi Catatan", lihat feedback kekayaan
- [ ] Test kamera:
  - [ ] Klik "Aktifkan Kamera"
  - [ ] Allow permission browser
  - [ ] Klik "Ambil Foto"
  - [ ] Preview muncul
  - [ ] Klik "Ulangi" untuk retake

**Expected**: Validasi form bekerja, kamera aktif, preview foto OK

#### C.3. Submit Absensi & Jurnal
- [ ] Pastikan semua field required terisi
- [ ] Submit button enabled (tidak disabled)
- [ ] Klik "Kirim Absensi & Jurnal"
- [ ] Loading spinner muncul
- [ ] Toast sukses muncul
- [ ] Form ter-reset
- [ ] Riwayat absen auto-refresh dengan data baru

**Expected**: Submit sukses, notif clear, data tercatat di DB

#### C.4. Riwayat Absensi
- [ ] Scroll ke "Riwayat Absensi & Jurnal Terkini"
- [ ] Verifikasi tabel menampilkan data terbaru
- [ ] Kolom: Tanggal & Jam, Kelas, Mapel, H, I, A, Status Masuk, Analisis
- [ ] Badge "Tepat Waktu" (hijau) atau "Terlambat" (merah)
- [ ] Klik "Muat Ulang", data refresh

**Expected**: Tabel lengkap, sortir descending, badge akurat

#### C.5. Analisis Jurnal AI (JIM)
- [ ] Klik tombol "Analisis" di riwayat
- [ ] Modal JIM terbuka
- [ ] Loading spinner muncul saat analisis
- [ ] Setelah selesai, tampil:
  - [ ] Badge Mode (A/B/C)
  - [ ] Skor kekayaan jurnal (0-10)
  - [ ] Progress bar skor
  - [ ] Ringkasan isi jurnal
  - [ ] (Mode A) Pertanyaan reflektif & ide kelas seru
  - [ ] (Mode B/C) Observasi, sinyal, hipotesis, topik, sentimen
  - [ ] Kekuatan & saran konkret
  - [ ] Keterbatasan analisis (honesty)
  - [ ] Pesan asisten untuk guru
- [ ] Klik "Analisis Ulang", re-generate analisis
- [ ] Tutup modal

**Expected**: AI analisis akurat, UI informatif, re-analyze bekerja

---

### D. Input & Rekap Nilai

#### D.1. Input Nilai Baru
- [ ] Switch ke tab "Input & Rekap Nilai"
- [ ] Pilih kelas dari dropdown
- [ ] Isi mata pelajaran (required)
- [ ] Isi keterangan penilaian (required, misal "Ulangan Harian 1")
- [ ] Section daftar siswa muncul
- [ ] Isi beberapa nilai:
  - [ ] Test valid: 75
  - [ ] Test valid: 100
  - [ ] Test valid: 0
  - [ ] Test invalid: 150 (harus error/warning)
  - [ ] Test invalid: -10 (harus error/warning)
- [ ] Kosongkan beberapa nilai (harus bisa submit tanpa isi semua)
- [ ] Klik "Simpan Nilai Siswa"
- [ ] Loading muncul
- [ ] Toast sukses
- [ ] Form reset
- [ ] Riwayat nilai auto-refresh

**Expected**: Validasi 0-100 strict, submit sukses, kosong tidak disimpan sebagai 0

#### D.2. Riwayat Nilai
- [ ] Scroll ke "Riwayat Nilai Terbaru"
- [ ] Verifikasi tabel menampilkan nilai yang baru diinput
- [ ] Kolom: Tanggal, Siswa, Kelas, Mata Pelajaran, Keterangan, Nilai
- [ ] Filter per kelas:
  - [ ] Pilih kelas tertentu
  - [ ] Hanya nilai kelas tersebut yang tampil
- [ ] Klik "Muat Ulang", data refresh

**Expected**: Tabel akurat, filter bekerja, sortir descending

#### D.3. Export Nilai Excel
- [ ] Scroll ke "Export Rekap Nilai Bulanan"
- [ ] Pilih kelas
- [ ] Pilih bulan (input type="month")
- [ ] Pilih mata pelajaran (opsional)
- [ ] Klik "Unduh"
- [ ] File Excel terdownload
- [ ] Buka Excel:
  - [ ] Header styled (bold, background abu)
  - [ ] Border tabel rapi
  - [ ] Data sesuai filter (kelas, bulan, mapel)
  - [ ] Format tanggal: DD/MM/YYYY

**Expected**: Excel terdownload, format profesional, data akurat

---

### E. Siswa Berisiko (AI Analisis)

#### E.1. Setup & Filter
- [ ] Switch ke tab "Siswa Berisiko"
- [ ] Pilih kelas dari dropdown
- [ ] Pilih rentang waktu (default 4 minggu)
- [ ] Pilih kategori:
  - [ ] Berisiko (tinggi & sedang)
  - [ ] Risiko tinggi
  - [ ] Risiko sedang
  - [ ] Kondisi aman
  - [ ] Semua siswa
- [ ] Klik "Analisis Pola"

**Expected**: Loading muncul, filter apply

#### E.2. Dashboard Analitik
- [ ] Verifikasi statistik cards muncul:
  - [ ] Total siswa
  - [ ] Risiko tinggi (merah)
  - [ ] Risiko sedang (kuning)
  - [ ] Kondisi aman (hijau)
- [ ] Verifikasi daftar siswa berisiko:
  - [ ] Card dengan border warna sesuai level
  - [ ] Avatar inisial nama
  - [ ] Badge risiko (Risiko Tinggi/Sedang/Aman)
  - [ ] Skor risiko
  - [ ] 3 metrik: Kehadiran %, Total Alpa, Streak Alpa
  - [ ] Pola terdeteksi (badges)
  - [ ] Ringkasan naratif AI
  - [ ] Tombol "Lihat Detail"

**Expected**: Dashboard informatif, kartu siswa lengkap, color coding jelas

#### E.3. Detail Siswa & Intervensi
- [ ] Klik "Lihat Detail" pada salah satu siswa
- [ ] Modal detail terbuka
- [ ] Verifikasi konten:
  - [ ] Info siswa (Nama, NIS, Kelas, Badge Risiko)
  - [ ] 3 metrik utama (Kehadiran, Alpa, Streak)
  - [ ] Pola ketidakhadiran terdeteksi (list badges)
  - [ ] Ringkasan naratif analisis (paragraph panjang)
  - [ ] Rekomendasi Guru BK (list bullet)
  - [ ] Rekomendasi Wali Kelas (list bullet)
  - [ ] Box WhatsApp peringatan dini
- [ ] Box WhatsApp:
  - [ ] Input nomor HP orang tua
  - [ ] Textarea draft pesan (pre-filled)
  - [ ] Edit pesan sesuai kebutuhan
  - [ ] Klik "Kirim WhatsApp"
  - [ ] (Note: Fitur WA hanya simulasi, belum full integrasi)

**Expected**: Modal detail lengkap, draft pesan contextual, UI interaktif

---

### F. Responsiveness & Mobile

#### F.1. Desktop (>992px)
- [ ] Sidebar full width (240px)
- [ ] Top bar fixed
- [ ] 2 kolom layout (workspace grid)
- [ ] Hover effects smooth
- [ ] Tooltips muncul

#### F.2. Tablet (768px - 992px)
- [ ] Sidebar off-canvas (overlay)
- [ ] Hamburger menu berfungsi
- [ ] Single column layout
- [ ] Touch-friendly buttons
- [ ] Bottom nav tidak muncul

#### F.3. Mobile (<768px)
- [ ] Bottom navigation bar muncul (4 tabs)
- [ ] Sidebar off-canvas (overlay)
- [ ] Hamburger menu berfungsi
- [ ] All stats cards stack vertical
- [ ] Forms full width
- [ ] Tables horizontal scroll
- [ ] Buttons min 44px height
- [ ] Tap targets tidak overlap
- [ ] Modals fit screen

**Expected**: UI adaptif, tidak ada broken layout, navigasi intuitif

---

### G. Error Handling & Edge Cases

#### G.1. Network Error
- [ ] Matikan server backend
- [ ] Refresh halaman
- [ ] Verifikasi error message muncul (toast)
- [ ] Coba load workspace
- [ ] Error state muncul dengan pesan informatif
- [ ] Nyalakan server
- [ ] Klik "Muat Ulang"
- [ ] Data berhasil dimuat

**Expected**: Error graceful, user tidak confused, recovery smooth

#### G.2. Invalid Input
- [ ] Submit absensi tanpa isi siswa → Error
- [ ] Submit jurnal tanpa mapel → Error + focus field
- [ ] Submit nilai > 100 → Warning + field merah
- [ ] Submit nilai < 0 → Warning + field merah
- [ ] Upload foto > 10MB → Error + toast
- [ ] Input jam selesai invalid format → Error

**Expected**: Validasi ketat, pesan jelas, focus ke field error

#### G.3. Session Expired
- [ ] Clear localStorage token
- [ ] Refresh halaman
- [ ] Redirect ke login
- [ ] Login ulang
- [ ] Redirect kembali ke workspace

**Expected**: Auto-redirect, session management aman

---

### H. Performance & UX

#### H.1. Loading States
- [ ] Verifikasi loading spinner muncul saat:
  - [ ] Load workspace
  - [ ] Load kelas & siswa
  - [ ] Submit absensi
  - [ ] Submit nilai
  - [ ] Analisis AI
  - [ ] Export Excel
- [ ] Tidak ada "flash of unstyled content"
- [ ] Staggered animation cards (delay 0.05s, 0.1s, 0.15s)

#### H.2. Smooth Interactions
- [ ] Hover effects smooth (0.3s transition)
- [ ] Button ripple/shine effect
- [ ] Modal slide in/out smooth
- [ ] Toast notification slide in dari bottom-right
- [ ] Page transitions fade
- [ ] No layout shift (CLS = 0)

**Expected**: Animasi profesional, tidak laggy, UX premium

---

## 🤖 Automated Testing

### Run API Integration Test:
```bash
# Install axios jika belum
npm install axios

# Run test script
node test-guru-api.js
```

### Expected Output:
```
==========================================================
ADINDA GURU PANEL - API INTEGRATION TEST
==========================================================

📝 Test Suite 1: Authentication
------------------------------------------------------------
✓ Login as Guru
  Token acquired: eyJhbGciOiJIUzI1N...
  Guru ID: 1

📊 Test Suite 2: Workspace Dashboard
------------------------------------------------------------
✓ Get Workspace Data
  Guru: Bu Siti Nurhaliza
  Total Kelas: 3
  Total Siswa: 90
  Assigned Classes: 3
  Reminders: 2

🏫 Test Suite 3: Kelas Management
------------------------------------------------------------
✓ Get All Kelas for Guru
  Found 5 classes
  Test Kelas ID: 1

👥 Test Suite 4: Student Management
------------------------------------------------------------
✓ Get Students in Kelas 1
  Found 30 students

⚙️  Test Suite 5: Guru Settings
------------------------------------------------------------
✓ Get Guru Settings

📋 Test Suite 6: Attendance History
------------------------------------------------------------
✓ Get Riwayat Absen
  Found 15 attendance records
  Test Jurnal ID: 42

🤖 Test Suite 7: JIM - Journal Analysis AI
------------------------------------------------------------
✓ Get Journal Analysis for Jurnal 42
✓ Preview Journal Richness

📝 Test Suite 8: Grade Management
------------------------------------------------------------
✓ Get Riwayat Nilai
  Found 120 grade records

🛡️  Test Suite 9: Error Handling
------------------------------------------------------------
✓ Get Students from Non-Existent Class
  Expected error: 404
✓ Get Analysis from Non-Existent Jurnal
  Expected error: 404

📤 Test Suite 10: Submit Validation
------------------------------------------------------------
✓ Submit Absen with Missing Data (Should Fail)
  Expected error: 400

==========================================================
TEST SUITE COMPLETED
==========================================================

✓ All critical endpoints tested
✓ Error handling verified
✓ Authentication working
```

---

## 📊 Testing Matrix

| Feature | Manual ✅ | Automated ✅ | Mobile ✅ | Edge Cases ✅ |
|---------|-----------|--------------|-----------|---------------|
| Login & Auth | ✓ | ✓ | ✓ | ✓ |
| Workspace Dashboard | ✓ | ✓ | ✓ | ✓ |
| Absensi Input | ✓ | - | ✓ | ✓ |
| Jurnal Input | ✓ | - | ✓ | ✓ |
| JIM AI Analisis | ✓ | ✓ | ✓ | ✓ |
| Nilai Input | ✓ | - | ✓ | ✓ |
| Nilai Export | ✓ | - | ✓ | ✓ |
| Siswa Berisiko | ✓ | - | ✓ | ✓ |
| Responsiveness | ✓ | - | ✓ | ✓ |
| Error Handling | ✓ | ✓ | ✓ | ✓ |

---

## 🐛 Bug Report Template

Jika menemukan bug, laporkan dengan format:

```
**Bug Title**: [Singkat dan deskriptif]

**Steps to Reproduce**:
1. 
2. 
3. 

**Expected Behavior**:
[Apa yang seharusnya terjadi]

**Actual Behavior**:
[Apa yang terjadi]

**Screenshots**:
[Lampirkan jika ada]

**Environment**:
- Browser: [Chrome 120 / Firefox 115 / Safari 16]
- OS: [Windows 11 / macOS 14 / Android 13]
- Screen Size: [1920x1080 / 375x667]

**Console Errors**:
```
[Paste console.log errors]
```

**Priority**: [Low / Medium / High / Critical]
```

---

## ✅ Sign-off Checklist

Sebelum deploy ke production:

- [ ] ✅ Semua test manual passed
- [ ] ✅ Automated API test passed
- [ ] ✅ Responsive di 3 breakpoints tested
- [ ] ✅ Error handling verified
- [ ] ✅ Performance < 3s load time
- [ ] ✅ No console errors
- [ ] ✅ Accessibility audit passed
- [ ] ✅ Security checklist verified
- [ ] ✅ Documentation updated
- [ ] ✅ Code reviewed by peer

---

**Tester Name**: ___________________  
**Date**: ___________________  
**Version**: 2.0.0  
**Status**: ⬜ PASS / ⬜ FAIL  

---

© 2024 ADINDA Testing Team
