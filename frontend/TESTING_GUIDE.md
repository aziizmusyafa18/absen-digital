# 🧪 Testing Guide - ADINDA UI/UX Final Polish

## 📋 Quick Testing Checklist

Panduan lengkap untuk testing semua perubahan UI/UX yang telah dilakukan.

---

## 🖥️ Desktop Testing (Layar ≥992px)

### Admin Panel Testing

#### ✅ Test 1: Sidebar & Navigation
1. Buka `admin.html` di browser desktop
2. **Expected:**
   - ✅ Sidebar terlihat di kiri (280px width)
   - ✅ Hamburger menu TIDAK terlihat
   - ✅ Bottom navigation TIDAK terlihat
   - ✅ Main content margin-left 280px

#### ✅ Test 2: Avatar Profil
1. Lihat pojok kanan atas navbar
2. **Expected:**
   - ✅ Avatar berbentuk **LINGKARAN** (border-radius: 50%)
   - ✅ Menampilkan initial huruf atau foto profil
   - ✅ Ukuran 40x40px

#### ✅ Test 3: Chatbot Position
1. Scroll ke bawah halaman
2. Lihat pojok kanan bawah
3. **Expected:**
   - ✅ Tombol chatbot terlihat (56x56px, bukan 60px)
   - ✅ Posisi: 90px dari bawah, 20px dari kanan
   - ✅ Tidak menutupi konten
   - ✅ Hover effect: scale(1.05)
   - ✅ Shadow: 0 4px 12px rgba(0,0,0,0.25)

#### ✅ Test 4: Chatbot Functionality
1. Klik tombol chatbot (ikon robot)
2. **Expected:**
   - ✅ Chat window muncul di atas tombol
   - ✅ Ukuran window: 380x500px
   - ✅ Posisi: 70px dari tombol toggle
   - ✅ Tidak overlap dengan konten lain
3. Ketik pesan dan kirim
4. **Expected:**
   - ✅ Pesan terkirim ke `/api/chatbot/ask`
   - ✅ Respons AI muncul
   - ✅ Scroll otomatis ke pesan terbaru

#### ✅ Test 5: Navigasi Antar Halaman
1. Klik menu di sidebar:
   - Dashboard → `admin.html`
   - Master Data → `admin-master-data.html`
   - Rekapitulasi → `admin-rekap.html`
   - WhatsApp Status → `admin-whatsapp.html`
2. **Expected:**
   - ✅ Semua link berfungsi
   - ✅ Active state highlight pada menu aktif
   - ✅ Chatbot tetap tersedia di semua halaman

---

## 📱 Mobile Testing (Layar <992px)

### Alat Testing yang Direkomendasikan
- Chrome DevTools (F12 → Toggle Device Toolbar)
- Responsive Design Mode di Firefox
- Real device: Android/iOS

### Device Simulasi yang Harus Ditest
- iPhone SE (375px)
- iPhone 12 Pro (390px)
- Samsung Galaxy S20 (360px)
- iPad Mini (768px)

---

### Admin Panel Mobile Testing

#### ✅ Test 6: Bottom Navigation Visibility
1. Resize browser ke 390px width (atau buka di HP)
2. **Expected:**
   - ✅ Sidebar TIDAK terlihat (hidden)
   - ✅ Hamburger menu TIDAK terlihat
   - ✅ Bottom navigation terlihat di bawah
   - ✅ Height bottom nav: 72px
   - ✅ Background: white dengan border-top
   - ✅ Shadow: 0 -4px 12px rgba(0,0,0,0.08)

#### ✅ Test 7: Bottom Nav - 6 Items Layout
1. Lihat bottom nav di mobile
2. **Expected:**
   - ✅ 6 item terlihat semua: Dashboard, Master Data, Rekap, WA Status, Akun, Logout
   - ✅ Tidak ada overflow horizontal
   - ✅ Setiap item max-width: 80px
   - ✅ Icon size: 1.25rem
   - ✅ Font size: 0.65rem
   - ✅ Text tidak terpotong (ellipsis jika terlalu panjang)

#### ✅ Test 8: Bottom Nav Active State
1. Klik item bottom nav satu per satu
2. **Expected:**
   - ✅ **Dashboard** → `admin.html` - Item pertama active
   - ✅ **Master Data** → `admin-master-data.html` - Item kedua active
   - ✅ **Rekap** → `admin-rekap.html` - Item ketiga active
   - ✅ **WA Status** → `admin-whatsapp.html` - Item keempat active
   - ✅ **Akun** → Modal profil terbuka (tidak redirect)
   - ✅ **Logout** → Redirect ke halaman login

#### ✅ Test 9: Bottom Nav - Active State Styling
1. Lihat item yang sedang active
2. **Expected:**
   - ✅ Color: `var(--primary-color)` (#0d6efd)
   - ✅ Background: `rgba(30, 58, 138, 0.08)`
   - ✅ Berbeda visual dengan item inactive

#### ✅ Test 10: Chatbot di Mobile
1. Scroll ke bawah halaman
2. **Expected:**
   - ✅ Tombol chatbot terlihat
   - ✅ Posisi: 90px dari bawah (DI ATAS bottom nav)
   - ✅ Ukuran: 52x52px (lebih kecil dari desktop)
   - ✅ Tidak menutupi bottom nav
   - ✅ Tidak overlap dengan konten
   - ✅ Right: 16px
3. Klik tombol chatbot
4. **Expected:**
   - ✅ Chat window muncul
   - ✅ Position: fixed, bottom 160px
   - ✅ Width: auto (left: 12px, right: 12px)
   - ✅ Max-height: 50vh atau 400px
   - ✅ Tidak overlap dengan bottom nav

#### ✅ Test 11: WhatsApp Status Page
1. Klik "WA Status" di bottom nav
2. **Expected:**
   - ✅ Redirect ke `admin-whatsapp.html`
   - ✅ Bottom nav tetap terlihat
   - ✅ Item "WA Status" dalam state active
   - ✅ Halaman menampilkan konten WA status
   - ✅ Chatbot tetap tersedia

#### ✅ Test 12: Logout Functionality
1. Klik tombol "Logout" di bottom nav
2. **Expected:**
   - ✅ Fungsi `logout()` dipanggil
   - ✅ LocalStorage/SessionStorage di-clear
   - ✅ Redirect ke halaman login
   - ✅ Tidak bisa kembali dengan tombol back browser

#### ✅ Test 13: Modal Profil di Mobile
1. Klik item "Akun" di bottom nav
2. **Expected:**
   - ✅ Modal profil terbuka
   - ✅ Modal overlay menutupi konten
   - ✅ Modal berada di tengah layar
   - ✅ Dapat di-close dengan tombol X atau backdrop click
   - ✅ Bottom nav tetap terlihat (z-index correct)

#### ✅ Test 14: Responsive Content Padding
1. Scroll sampai bawah halaman
2. **Expected:**
   - ✅ Konten tidak tertutup bottom nav
   - ✅ Padding-bottom minimal 5rem (80px)
   - ✅ Dapat scroll sampai konten terakhir terlihat penuh

---

### Guru Panel Mobile Testing

#### ✅ Test 15: Guru Bottom Nav (4 Items)
1. Login sebagai guru
2. Resize ke mobile view
3. **Expected:**
   - ✅ Bottom nav terlihat dengan 4 item:
     - 📈 Ringkasan
     - ✅ Absensi
     - 📝 Nilai
     - ⚠️ Berisiko
   - ✅ Setiap item lebih lebar (flex: 1, max 4 items)
   - ✅ Font lebih besar dari admin (0.75rem vs 0.65rem)
   - ✅ Icon size: 1.4rem

#### ✅ Test 16: Guru Chatbot
1. Lihat pojok kanan bawah
2. **Expected:**
   - ✅ Chatbot tersedia
   - ✅ Posisi di atas bottom nav
   - ✅ Fungsi sama dengan admin

#### ✅ Test 17: Hamburger Menu Removal
1. Check navbar guru di mobile
2. **Expected:**
   - ✅ Hamburger button TIDAK terlihat
   - ✅ Class: `d-lg-flex d-none`
   - ✅ Tidak ada menu toggle di mobile

---

### Orang Tua Panel Testing

#### ✅ Test 18: Ortu Chatbot
1. Login sebagai orang tua
2. **Expected:**
   - ✅ Chatbot tersedia
   - ✅ Size: 56px (desktop), 52px (mobile)
   - ✅ Position: bottom 20px, right 20px
   - ✅ Hover effect: scale(1.05)
   - ✅ Fungsi kirim pesan berfungsi

#### ✅ Test 19: Ortu No Bottom Nav
1. Lihat layout ortu.html
2. **Expected:**
   - ✅ Tidak ada bottom nav (by design)
   - ✅ Layout single page dengan tabs
   - ✅ Chatbot tidak overlap dengan konten

---

## 🔍 Cross-Browser Testing

### Chrome
- [ ] Desktop: ≥90
- [ ] Mobile: Latest

### Firefox
- [ ] Desktop: ≥88
- [ ] Mobile: Latest

### Safari
- [ ] Desktop: ≥14
- [ ] iOS: ≥14

### Edge
- [ ] Desktop: ≥90

---

## 🎨 Visual Regression Testing

### Admin Avatar
```
Before: ◼️ Square (no border-radius)
After:  ⚫ Circle (border-radius: 50%)
```

### Chatbot Size
```
Before: 60x60px
After:  56x56px (desktop), 52x52px (mobile)
```

### Bottom Nav Items
```
Before (Admin): 5 items (Dashboard, Master Data, Rekap, Berisiko, Akun)
After (Admin):  6 items (Dashboard, Master Data, Rekap, WA Status, Akun, Logout)
```

---

## 🐛 Common Issues & Debugging

### Issue: Bottom nav tidak terlihat di mobile
**Check:**
```css
@media (max-width: 992px) {
  .admin-mobile-nav {
    display: flex; /* Harus flex, bukan none */
  }
}
```

### Issue: Chatbot menutupi bottom nav
**Check:**
```css
.chat-widget {
  bottom: 90px; /* Harus > 72px (tinggi bottom nav) */
  z-index: 1001; /* Harus < 1002 (z-index bottom nav) */
}
```

### Issue: 6 items overflow horizontal
**Check:**
```css
.admin-mobile-nav-btn {
  max-width: 80px;    /* Limit width */
  font-size: 0.65rem; /* Small text */
  flex: 1;            /* Equal distribution */
}
```

### Issue: Avatar masih persegi
**Check:**
```html
<div ... style="...;border-radius:50%;"> <!-- Must have border-radius -->
```

### Issue: Logout button tidak bekerja
**Check:**
1. Fungsi `logout()` ada di script?
2. Clear localStorage/sessionStorage?
3. Redirect path benar?

---

## 📊 Performance Testing

### Load Time
- [ ] First Contentful Paint: <1.5s
- [ ] Largest Contentful Paint: <2.5s
- [ ] Time to Interactive: <3.5s

### Chatbot Performance
- [ ] Toggle animation: <300ms
- [ ] API response time: <2s
- [ ] Message rendering: <100ms

### Bottom Nav Performance
- [ ] Click response: <50ms
- [ ] Active state change: <100ms
- [ ] Page transition: <500ms

---

## ✅ Final Checklist

### Pre-Production
- [ ] All 19 test cases passed
- [ ] No console errors
- [ ] No 404 network errors
- [ ] All images load
- [ ] All fonts load
- [ ] CSS compiled correctly
- [ ] JS minified (optional)

### Documentation
- [ ] FINAL_UI_POLISH.md reviewed
- [ ] TESTING_GUIDE.md (this file) followed
- [ ] Screenshots taken (before/after)
- [ ] Video demo recorded (optional)

### Team Sign-off
- [ ] Developer tested
- [ ] Designer reviewed
- [ ] Product owner approved
- [ ] QA passed

---

## 📸 Screenshot Checklist

Ambil screenshot untuk dokumentasi:

1. **Admin Desktop**
   - Sidebar dengan avatar lingkaran
   - Chatbot positioning (tidak overlap)
   - Full page view

2. **Admin Mobile**
   - Bottom nav 6 items
   - Chatbot above bottom nav
   - Active state pada setiap halaman

3. **Guru Mobile**
   - Bottom nav 4 items
   - Hamburger hidden
   - Chatbot visible

4. **Ortu Mobile**
   - Chatbot dengan styling baru
   - No bottom nav

---

## 🚀 Deployment Checklist

- [ ] Git commit semua perubahan
- [ ] Git push ke repository
- [ ] Pull request created & reviewed
- [ ] Merge to main/production branch
- [ ] Deploy to staging environment
- [ ] Run automated tests (if any)
- [ ] Manual testing on staging
- [ ] Deploy to production
- [ ] Monitor error logs (24h)
- [ ] User acceptance testing

---

## 📞 Support & Contact

Jika menemukan bug atau issue:
1. Screenshot issue
2. Browser & device info
3. Steps to reproduce
4. Expected vs actual behavior
5. Report ke developer team

---

**Guide Version:** 1.0.0  
**Last Updated:** 3 Desember 2026  
**Status:** ✅ Ready for Testing  
**Estimated Testing Time:** 60-90 minutes (complete)
