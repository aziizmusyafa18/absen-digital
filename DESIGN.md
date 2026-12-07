# Design System: ADINDA Dashboard (Admin & Teacher Workspace)

Dial: ENERGY 1 / RHYTHM 2 / MOTION 1

## Design Token & Brand Identity
- **Primary Palette:**
  - Official Navy / Deep Blue (`--primary-color`: `#1e3a8a`, `--primary-dark`: `#1e293b`)
  - Accent / Bright Blue (`--primary-light`: `#3b82f6`)
  - Neutral Background (`--bg-main`: `#f8fafc`, `--bg-surface`: `#ffffff`, `--bg-alt`: `#f1f5f9`)
- **Typography:**
  - Font Family: "Plus Jakarta Sans", -apple-system, sans-serif (dipilih untuk keterbacaan tabel, angka jadwal, dan form operasional sekolah)
  - Scale: 12px (caption), 14px (body), 16px (subheading), 20px (heading), 26px (display)
- **Elevation & Shadows:**
  - `--shadow-sm`: 0 1px 3px rgba(0, 0, 0, 0.05)
  - `--shadow-md`: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -1px rgba(0, 0, 0, 0.03)
  - `--shadow-lg`: 0 10px 15px -3px rgba(0, 0, 0, 0.05), 0 4px 6px -2px rgba(0, 0, 0, 0.02)
- **Border Radius:**
  - `--radius-sm`: 6px
  - `--radius-md`: 10px
  - `--radius-lg`: 14px
  - `--radius-xl`: 20px
- **Status Colors:**
  - Success (Hadir/Selesai/Terkirim): `#10b981` (bg `#dcfce7`, text `#065f46`)
  - Warning (Izin/Berlangsung/Menunggu): `#f59e0b` (bg `#fef3c7`, text `#92400e`)
  - Danger (Alpha/Risiko Tinggi/Gagal): `#ef4444` (bg `#fee2e2`, text `#991b1b`)
  - Info (Akan Berlangsung/Refleksi): `#0ea5e9` (bg `#e0f2fe`, text `#075985`)

## Teacher Workspace Guidelines (Anti-Slop Compliance)
1. **Purposeful Hierarchy (RHYTHM 2):** Halaman beranda guru memprioritaskan jadwal penugasan hari ini dan progres absensi/jurnal di bagian utama, diikuti pengingat tugas, cakupan nilai, serta aktivitas terbaru.
2. **Evidence-Only Metrics:** Seluruh angka statistik, progres, jadwal, dan indikator risiko diambil langsung dari database (`GuruKelas`, `Siswa`, `Jurnal`, `Absensi`, `Nilai`) tanpa nilai dummy.
3. **Calm Elevation & Clean Surfaces:** Card statis duduk datar (`box-shadow: var(--shadow-sm)`, border `#e2e8f0`); hanya elemen yang benar-benar interaktif menunjukkan hover/cursor pointer.
4. **Accessibility & Mobile First:** Target sentuh minimal 44x44px, kontras teks minimal 4.5:1 (WCAG AA), navigasi keyboard lengkap (`Tab`, `Enter`, `Escape`), dan state eksplisit (loading, empty, error) pada setiap panel data.
