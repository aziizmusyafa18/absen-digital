# 📚 ADINDA - Panel Guru Documentation

## 🎯 Overview
Panel Guru ADINDA adalah workspace digital untuk guru mengelola absensi, jurnal mengajar, penilaian siswa, dan analisis pola kehadiran berbasis AI.

---

## ✨ Fitur Utama

### 1. **Ringkasan Kerja (Workspace Dashboard)**
- **Jadwal Mengajar Hari Ini**: Menampilkan semua kelas yang diampu dengan status real-time
- **Statistik Harian**: Total kelas, siswa, absensi selesai, dan kehadiran tercatat
- **Progres Pembelajaran**: Tracking absensi, jurnal, dan kelengkapan nilai per kelas
- **Pengingat Cerdas**: Notifikasi otomatis untuk tugas yang belum diselesaikan
- **Aktivitas Terbaru**: Timeline aktivitas absensi dan input nilai

**Status Kelas:**
- 🟢 **Selesai**: Absensi dan jurnal sudah terisi hari ini
- 🟡 **Berlangsung**: Sudah melewati jam wajib masuk, belum diabsen
- 🔵 **Akan Berlangsung**: Belum melewati jam wajib masuk
- ⚪ **Belum Diatur**: Jam wajib masuk belum dikonfigurasi

### 2. **Absensi & Jurnal Mengajar**
#### Fitur Absensi:
- **Quick Status Selection**: Hadir, Izin, atau Alpha dengan satu klik
- **Bulk Action**: Tandai semua siswa hadir sekaligus
- **Live Search**: Cari siswa secara real-time
- **Status Summary**: Ringkasan langsung H/I/A

#### Fitur Jurnal:
- **Input Lengkap**: Mata pelajaran, materi, jam selesai, catatan refleksi
- **Foto Kegiatan**: Ambil foto langsung dari kamera atau upload
- **Preview Kekayaan Catatan**: Evaluasi kualitas catatan sebelum submit
- **Tracking Keterlambatan**: Otomatis hitung keterlambatan vs jam wajib

#### ADINDA JIM (Journal Intelligence Module):
- **Mode A - Pemandu Refleksi**: Untuk catatan singkat/minimal
  - Pertanyaan reflektif untuk meningkatkan kualitas catatan
  - Ide aktivitas kelas yang menyenangkan
  - Panduan aspek yang perlu dicatat

- **Mode B/C - Analisis Substantif**: Untuk catatan kaya & detail
  - Observasi eksplisit dari catatan
  - Sinyal tersirat (inferensi AI)
  - Hipotesis pembelajaran
  - Topik & kategori otomatis
  - Sentimen & nada reflektif
  - Kekuatan yang tampak
  - Saran konkret KBM berikutnya

### 3. **Input & Rekap Nilai**
#### Input Nilai:
- **Batch Input**: Isi nilai seluruh kelas sekaligus
- **Validasi Real-time**: Cek range 0-100 otomatis
- **Flexible Entry**: Kosongkan nilai yang belum ada (tidak disimpan sebagai 0)
- **Metadata Lengkap**: Mata pelajaran, keterangan penilaian, tanggal otomatis

#### Riwayat Nilai:
- **Filter per Kelas**: Lihat nilai spesifik kelas
- **Timeline View**: Urutan kronologis terbaru
- **Detail Lengkap**: Siswa, kelas, mapel, keterangan, nilai, tanggal

#### Export Excel:
- **Rekap Harian**: Export nilai per tanggal
- **Rekap Bulanan**: Export nilai per bulan
- **Format Profesional**: Header styled, bordered, siap cetak
- **Filter Fleksibel**: Pilih kelas, bulan, mata pelajaran

### 4. **Analisis Siswa Berisiko (AI)**
#### Kriteria Risiko:
- **Risiko Tinggi**: Kehadiran < 75% atau streak alpa > 3
- **Risiko Sedang**: Kehadiran 75-85% atau pola tidak wajar
- **Kondisi Aman**: Kehadiran > 85%, tidak ada pola berisiko

#### Analisis AI:
- **Pola Terdeteksi**: 
  - Alpa berturut-turut 3+ hari
  - Kehadiran rendah < 75%
  - Pola hari tertentu (Senin/Jumat)
  - Mapel tertentu sering alpha
  - Pola setelah libur

#### Dashboard Analitik:
- **Statistik Real-time**: Total siswa, risiko tinggi/sedang/aman
- **Kartu Siswa Detail**: Persentase kehadiran, total alpa, streak alpa
- **Ringkasan Naratif**: Deskripsi AI tentang kondisi siswa
- **Rekomendasi Aksi**: Panduan untuk Guru BK dan Wali Kelas

#### Intervensi Dini:
- **Draft Pesan WhatsApp**: Template komunikasi ke orang tua
- **Personalisasi**: Edit pesan sesuai kondisi spesifik
- **Antrean WhatsApp**: Terintegrasi dengan sistem WA sekolah

---

## 🔐 Keamanan & Validasi

### Backend Validation:
✅ JWT Authentication wajib untuk semua endpoint  
✅ Guru hanya bisa akses data kelas yang diampu  
✅ Validasi jam masuk vs jam wajib (toleransi 10 menit)  
✅ Validasi range nilai 0-100  
✅ Sanitasi input untuk mencegah SQL injection  
✅ Rate limiting untuk mencegah spam API  

### Frontend Validation:
✅ Form validation sebelum submit  
✅ Disabled state untuk mencegah double submit  
✅ Confirm dialog untuk aksi penting  
✅ Error handling dengan pesan user-friendly  
✅ Auto-save warning jika ada perubahan belum tersimpan  

---

## 📊 API Endpoints

### Authentication
```
POST /api/auth/login
Body: { identifier, password, role: 'guru' }
Response: { token, user }
```

### Workspace Dashboard
```
GET /api/guru/workspace
Headers: Authorization: Bearer <token>
Response: {
  guru: {...},
  stats: {...},
  assigned_classes: [...],
  reminders: [...],
  recent_activity: [...]
}
```

### Kelas Management
```
GET /api/guru/kelas
GET /api/guru/kelas/:kelasId/siswa
GET /api/guru/settings
```

### Absensi & Jurnal
```
POST /api/guru/absen
Body: {
  kelas_id,
  siswa_list: [{ siswa_id, status, keterangan }],
  jurnal_data: { jam_selesai, mata_pelajaran, materi, catatan, foto_kegiatan }
}

GET /api/guru/riwayat
```

### JIM (Journal Intelligence)
```
POST /api/guru/jurnal/preview-analisis
Body: { materi, mata_pelajaran, catatan }
Response: { richness, tips }

GET /api/guru/jurnal/:id/analisis?force=true
POST /api/guru/jurnal/:id/analisis (re-analyze)
```

### Nilai Management
```
POST /api/guru/nilai
Body: {
  kelas_id,
  mata_pelajaran,
  keterangan,
  nilai_list: [{ siswa_id, nilai, keterangan }]
}

GET /api/guru/riwayat-nilai
GET /api/guru/export-nilai?jenis=bulanan&bulan=2024-01&kelas_id=1
```

---

## 🎨 UI/UX Features

### Design System:
- **Color Theme**: Biru Dinas Professional (#1e3a8a)
- **Typography**: Plus Jakarta Sans + Outfit
- **Spacing**: Consistent 8px grid system
- **Radius**: 6px (sm), 10px (md), 14px (lg), 20px (xl)
- **Shadows**: Subtle elevation with 3 levels
- **Animation**: Smooth 0.3s cubic-bezier transitions

### Responsive Breakpoints:
- **Desktop Large**: ≥1200px - Full sidebar, 2-column layouts
- **Desktop**: ≥992px - Sidebar collapses to rail
- **Tablet**: 768px-991px - Off-canvas sidebar
- **Mobile**: <768px - Bottom navigation, single column

### Accessibility:
✅ ARIA labels untuk semua interactive elements  
✅ Keyboard navigation support (Tab, Enter, Esc)  
✅ Skip link untuk screen readers  
✅ Focus indicators yang jelas  
✅ Semantic HTML structure  
✅ Color contrast ratio WCAG AA compliant  

### Mobile Optimizations:
- Bottom quick navigation bar (4 tabs)
- Touch-friendly 44px minimum tap targets
- Swipeable sidebar overlay
- Responsive tables dengan horizontal scroll
- Compressed stats cards untuk layar kecil

---

## 🔄 Real-time Features

### Socket.IO Events:
```javascript
// Server emits ketika guru submit absen:
socket.to('admin').emit('new-absen', {
  jurnal_id,
  guru_id,
  guru_name,
  kelas_id,
  kelas_name,
  mata_pelajaran,
  total_hadir,
  total_izin,
  total_alpha,
  is_terlambat,
  menit_keterlambatan
});

// Broadcast ke orang tua siswa
socket.emit('new-absen-all', notificationData);
```

### Live Clock:
- Sync dengan server WIB timezone
- Update setiap 15 detik
- Re-sync saat tab kembali ke foreground

---

## 🧪 Testing

### Manual Testing Checklist:
- [ ] Login sebagai guru
- [ ] Load workspace dashboard
- [ ] Select kelas dan load daftar siswa
- [ ] Submit absensi dengan berbagai status
- [ ] Upload foto kegiatan
- [ ] Submit jurnal dengan catatan lengkap
- [ ] Lihat analisis JIM
- [ ] Input nilai siswa dengan validasi
- [ ] Export rekap nilai Excel
- [ ] Jalankan analisis siswa berisiko
- [ ] Test responsive di mobile
- [ ] Test error handling (koneksi terputus, dll)

### Automated Testing:
```bash
# Run API integration test
node test-guru-api.js
```

---

## 🐛 Known Issues & Fixes

### Issue: Jam wajib belum diatur
**Fix**: Admin harus set jam_mulai di tabel GuruKelas atau Guru

### Issue: Foto tidak muncul setelah diambil
**Fix**: Pastikan browser memiliki permission kamera, cek dataURL format

### Issue: Submit button disabled terus
**Fix**: Pastikan semua field required terisi dan attendanceMap tidak kosong

### Issue: JIM analisis tidak muncul
**Fix**: Check GEMINI_API_KEY di .env, pastikan valid dan memiliki quota

---

## 🚀 Performance Optimizations

### Frontend:
- Lazy load images dengan loading skeleton
- Debounce search input (300ms)
- Cache kelas list untuk menghindari reload berulang
- Staggered animation untuk smooth rendering
- Minimal DOM manipulation

### Backend:
- Eager loading untuk mengurangi N+1 queries
- Index pada foreign keys (guru_id, kelas_id, siswa_id)
- Transaction untuk atomic operations
- Pagination untuk riwayat besar

---

## 📱 Browser Support

✅ Chrome 90+  
✅ Firefox 88+  
✅ Safari 14+  
✅ Edge 90+  
✅ Mobile Chrome (Android)  
✅ Mobile Safari (iOS)  

---

## 🛠️ Development Guide

### File Structure:
```
frontend/public/
├── guru.html              # Main HTML template
├── js/
│   └── guru-workspace.js  # All business logic & API calls
└── css/
    └── style.css          # Complete styling

backend/
├── routes/
│   └── guru.js            # All guru endpoints
├── utils/
│   └── journalAnalystAI.js # JIM AI module
└── models/
    ├── Guru.js
    ├── Jurnal.js
    ├── Absensi.js
    └── Nilai.js
```

### Adding New Features:
1. Add API endpoint di `backend/routes/guru.js`
2. Add function di `guru-workspace.js`
3. Add UI element di `guru.html`
4. Add styling di `style.css`
5. Test manually & add to test script
6. Update documentation

### Code Style:
- ES5 syntax untuk browser compatibility
- 2 spaces indentation
- camelCase untuk variables
- PascalCase untuk components
- Descriptive function names
- Comments untuk complex logic

---

## 📞 Support

**Tim Pengembang**: ADINDA Development Team  
**Email**: admin@adinda-system.com  
**Docs**: https://docs.adinda-system.com  

---

## 📄 License

© 2024 ADINDA Digital Attendance System. All Rights Reserved.

---

**Version**: 2.0.0  
**Last Updated**: December 2024  
**Status**: Production Ready ✅
