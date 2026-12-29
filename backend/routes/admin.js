const express = require('express');
const { authMiddleware, adminOnly } = require('../middleware/auth');
const { Jurnal, Absensi, Siswa, Kelas, Guru, OrangTua, JurnalAnalisisLog, sequelize } = require('../models');
const { getWaStatus, logoutWa, refreshQr } = require('../utils/whatsapp');
const { generateGeminiText } = require('../utils/aiClient');
const { recordJurnalAnalysisLog } = require('../utils/jimAnalysisLogger');
const { Op } = require('sequelize');
const router = express.Router();

// Dashboard - overview semua absen hari ini
router.get('/dashboard', authMiddleware, adminOnly, async (req, res) => {
  try {
    console.log('Dashboard endpoint called');
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Get start and end of today in proper timezone
    const startOfToday = new Date(today);
    const endOfToday = new Date(today);
    endOfToday.setHours(23, 59, 59, 999);

    console.log('Start of today:', startOfToday);
    console.log('End of today:', endOfToday);

    // Jalankan query secara paralel untuk efisiensi
    const [jurnalHariIni, totalGuru, totalSiswa] = await Promise.all([
      Jurnal.findAll({
        where: {
          tanggal: {
            [Op.between]: [startOfToday, endOfToday]
          }
        },
        include: [
          {
            model: Guru,
            as: 'Guru',
            attributes: ['nama', 'mapel', 'jam_mulai']
          },
          {
            model: Kelas,
            as: 'Kelas',
            attributes: ['nama']
          },
          {
            model: Absensi,
            include: [{
              model: Siswa,
              attributes: ['nama', 'nis']
            }]
          }
        ],
        order: [['createdAt', 'DESC']]
      }),
      Guru.count(),
      Siswa.count()
    ]);

    console.log('Jurnal found:', jurnalHariIni.length);

    // Hitung statistik
    const totalJurnal = jurnalHariIni.length;

    // Hitung total siswa hadir
    const totalSiswaHadir = jurnalHariIni.reduce((total, jurnal) => {
      if (jurnal.Absensis) {
        return total + jurnal.Absensis.filter(a => a.status === 'hadir').length;
      }
      return total;
    }, 0);

    console.log('Total jurnal:', totalJurnal, 'Total siswa hadir:', totalSiswaHadir);

    res.json({
      jurnal_hari_ini: jurnalHariIni,
      statistik: {
        total_jurnal: totalJurnal,
        total_siswa_hadir: totalSiswaHadir,
        total_guru: totalGuru,
        total_siswa: totalSiswa
      }
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).json({ error: 'Gagal memuat dashboard admin' });
  }
});

// GET WA Status
router.get('/whatsapp/status', authMiddleware, adminOnly, async (req, res) => {
  try {
    const status = getWaStatus();
    res.json({
      status: status.status,
      ready: Boolean(status.ready),
      qr: status.qr || null,
      error: status.error ? 'Gateway WhatsApp mengalami gangguan' : null
    });
  } catch (error) {
    console.error('WA status error:', error);
    res.status(500).json({ error: 'Gagal mengambil status WhatsApp' });
  }
});

// POST: Logout WhatsApp (hapus session, paksa scan ulang QR)
router.post('/whatsapp/logout', authMiddleware, adminOnly, async (req, res) => {
  try {
    await logoutWa();
    res.json({ success: true, message: 'WhatsApp Gateway logout. Silakan scan QR code ulang.' });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server' });
  }
});

// POST: Refresh / Inisialisasi ulang WhatsApp QR
router.post('/whatsapp/refresh', authMiddleware, adminOnly, async (req, res) => {
  try {
    await refreshQr();
    res.json({ success: true, message: 'WhatsApp Gateway diinisialisasi ulang. Cek status QR.' });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server' });
  }
});

// Get semua jurnal dengan filter
router.get('/jurnal', authMiddleware, adminOnly, async (req, res) => {
  try {
    const { tanggal, kelas_id, guru_id } = req.query;

    const whereClause = {};

    if (tanggal) {
      const startDate = new Date(tanggal);
      startDate.setHours(0, 0, 0, 0);
      const endDate = new Date(tanggal);
      endDate.setHours(23, 59, 59, 999);

      whereClause.tanggal = {
        [Op.between]: [startDate, endDate]
      };
    }

    if (kelas_id) {
      whereClause.kelas_id = kelas_id;
    }

    if (guru_id) {
      whereClause.guru_id = guru_id;
    }

    const jurnal = await Jurnal.findAll({
      where: whereClause,
      include: [
        {
          model: Guru,
          as: 'Guru',
          attributes: ['nama', 'mapel', 'nip']
        },
        {
          model: Kelas,
          as: 'Kelas',
          attributes: ['nama']
        },
        {
          model: Absensi,
          include: [{
            model: Siswa,
            attributes: ['nama', 'nis']
          }]
        }
      ],
      order: [['tanggal', 'DESC'], ['createdAt', 'DESC']]
    });

    res.json(jurnal);
  } catch (error) {
    res.status(500).json({ error: 'Terjadi kesalahan pada server' });
  }
});

// Export laporan ke Excel (simplified - bisa tambah library excel)
router.get('/export', authMiddleware, adminOnly, async (req, res) => {
  try {
    const { tanggal_mulai, tanggal_selesai } = req.query;

    const whereClause = {};

    if (tanggal_mulai && tanggal_selesai) {
      whereClause.tanggal = {
        [Op.between]: [
          new Date(tanggal_mulai),
          new Date(tanggal_selesai)
        ]
      };
    }

    const jurnal = await Jurnal.findAll({
      where: whereClause,
      include: [
        {
          model: Guru,
          as: 'Guru',
          attributes: ['nama', 'mapel']
        },
        {
          model: Kelas,
          as: 'Kelas',
          attributes: ['nama']
        },
        {
          model: Absensi,
          include: [{
            model: Siswa,
            attributes: ['nama', 'nis']
          }]
        }
      ],
      order: [['tanggal', 'DESC']]
    });

    // Format data untuk export
    const exportData = jurnal.map(jurnal => ({
      Tanggal: jurnal.tanggal,
      Guru: jurnal.Guru.nama,
      'Mata Pelajaran': jurnal.mata_pelajaran,
      Kelas: jurnal.Kelas.nama,
      'Jam Mulai': jurnal.jam_mulai,
      'Jam Selesai': jurnal.jam_selesai,
      'Total Hadir': jurnal.Absensis.filter(a => a.status === 'hadir').length,
      'Total Izin': jurnal.Absensis.filter(a => a.status === 'izin').length,
      'Total Alpha': jurnal.Absensis.filter(a => a.status === 'tanpa_ket').length
    }));

    res.json({
      success: true,
      data: exportData,
      message: 'Data berhasil diexport (gunakan library excel untuk download file)'
    });
  } catch (error) {
    res.status(500).json({ error: 'Terjadi kesalahan pada server' });
  }
});

// CRUD untuk data master (kelas, siswa, guru, ortu)
router.get('/guru', authMiddleware, adminOnly, async (req, res) => {
  try {
    const guru = await Guru.findAll({
      attributes: { exclude: ['password'] },
      order: [['nama', 'ASC']]
    });
    res.json(guru);
  } catch (error) {
    res.status(500).json({ error: 'Terjadi kesalahan pada server' });
  }
});

router.get('/siswa', authMiddleware, adminOnly, async (req, res) => {
  try {
    const siswa = await Siswa.findAll({
      include: [{
        model: Kelas,
        attributes: ['nama']
      }],
      order: [['nama', 'ASC']]
    });
    res.json(siswa);
  } catch (error) {
    res.status(500).json({ error: 'Terjadi kesalahan pada server' });
  }
});

// GET: Preview antrian notifikasi WA hari ini (siswa yang bermasalah)
router.get('/notifikasi/preview', authMiddleware, adminOnly, async (req, res) => {
  try {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    const absensiHariIni = await Absensi.findAll({
      where: {
        createdAt: { [Op.between]: [startOfDay, endOfDay] },
        status: { [Op.ne]: 'hadir' }
      },
      include: [
        { model: Siswa, attributes: ['id', 'nama', 'nis', 'no_hp_ortu'] },
        { model: Jurnal, attributes: ['mata_pelajaran'] }
      ]
    });

    // Kelompokkan per siswa
    const absensiPerSiswa = {};
    absensiHariIni.forEach(absen => {
      if (!absen.Siswa) return;
      const sId = absen.Siswa.id;
      if (!absensiPerSiswa[sId]) {
        absensiPerSiswa[sId] = {
          siswa: {
            id: absen.Siswa.id,
            nama: absen.Siswa.nama,
            nis: absen.Siswa.nis,
            no_hp_ortu: absen.Siswa.no_hp_ortu,
            akan_dikirim: !!absen.Siswa.no_hp_ortu
          },
          rekapan: []
        };
      }
      const statusLabel = absen.status === 'tanpa_ket' ? 'Alpa' : (absen.status === 'izin' ? 'Izin' : absen.status);
      absensiPerSiswa[sId].rekapan.push({
        mapel: absen.Jurnal ? absen.Jurnal.mata_pelajaran : '-',
        status: statusLabel
      });
    });

    const totalSiswa = Object.keys(absensiPerSiswa).length;
    const akanDikirim = Object.values(absensiPerSiswa).filter(d => d.siswa.akan_dikirim).length;

    res.json({
      success: true,
      info: `Jadwal kirim otomatis: Setiap hari pukul 14:00 WIB`,
      total_siswa_bermasalah: totalSiswa,
      total_akan_dikirim_wa: akanDikirim,
      antrian: Object.values(absensiPerSiswa)
    });
  } catch (error) {
    res.status(500).json({ error: 'Terjadi kesalahan pada server' });
  }
});

// POST: Trigger manual pengiriman notifikasi WA (untuk testing)
router.post('/notifikasi/trigger', authMiddleware, adminOnly, async (req, res) => {
  try {
    const { sendWhatsAppMessage } = require('../utils/whatsapp');

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    const absensiHariIni = await Absensi.findAll({
      where: {
        createdAt: { [Op.between]: [startOfDay, endOfDay] },
        status: { [Op.ne]: 'hadir' }
      },
      include: [
        { model: Siswa, attributes: ['id', 'nama', 'no_hp_ortu'] },
        { model: Jurnal, attributes: ['mata_pelajaran'] }
      ]
    });

    if (absensiHariIni.length === 0) {
      return res.json({ success: true, message: 'Tidak ada absen bermasalah hari ini. Tidak ada WA yang dikirim.' });
    }

    const absensiPerSiswa = {};
    absensiHariIni.forEach(absen => {
      if (!absen.Siswa) return;
      const sId = absen.Siswa.id;
      if (!absensiPerSiswa[sId]) {
        absensiPerSiswa[sId] = { siswa: absen.Siswa, rekapan: [] };
      }
      const statusLabel = absen.status === 'tanpa_ket' ? 'alpa' : absen.status;
      absensiPerSiswa[sId].rekapan.push({
        mapel: absen.Jurnal ? absen.Jurnal.mata_pelajaran : '-',
        status: statusLabel
      });
    });

    const tanggalStr = new Date().toLocaleDateString('id-ID', { year: 'numeric', month: 'long', day: 'numeric' });
    const jam = new Date().getHours();
    let waktu = 'Pagi';
    if (jam >= 11 && jam < 15) waktu = 'Siang';
    else if (jam >= 15 && jam < 18) waktu = 'Sore';
    else if (jam >= 18) waktu = 'Malam';

    let dikirim = 0;
    const { getStudentAttendanceData, detectHeuristicPatterns } = require('../utils/attendancePatternAI');

    for (const sId in absensiPerSiswa) {
      const data = absensiPerSiswa[sId];
      if (!data.siswa.no_hp_ortu) continue;

      let infoTambahan = '';
      try {
        const histData = await getStudentAttendanceData(data.siswa.id, 4);
        const heuristik = detectHeuristicPatterns(histData.stats);
        if (heuristik.patterns.length > 0) {
          const listPola = heuristik.patterns.map(p => `• ${p.nama}: ${p.keterangan}`).join('\n');
          infoTambahan = `\n[PERINGATAN DINI AI - POLA KETIDAKHADIRAN TERDETEKSI (${heuristik.riskLevel})]:\n${listPola}\n(Sampaikan hal ini sebagai atensi penting bagi orang tua secara santun namun tegas)`;
        }
      } catch (errPola) {
        console.warn('Gagal analisis pola siswa ID:', data.siswa.id, errPola.message);
      }

      const listMasalah = data.rekapan.map(r => `- Mapel ${r.mapel}: ${r.status.toUpperCase()}`).join('\n');
      let pesan = '';
      try {
        if (!process.env.GEMINI_API_KEY) throw new Error('No Key');
        const prompt = `Kamu adalah Asisten AI Bimbingan Konseling Sekolah.
Tugasmu merangkum ketidakhadiran harian siswa dan mengirim laporan ke orang tuanya via WhatsApp.
Data Siswa: ${data.siswa.nama}
Tanggal: ${tanggalStr}
Rincian Absen Hari Ini:
${listMasalah}
${infoTambahan}

Instruksi Khusus (SANGAT PENTING):
1. Awali kalimat TEPAT dengan: "Selamat ${waktu.toLowerCase()} Bapak/Ibu, berikut adalah rekap absensi harian ananda ${data.siswa.nama} pada hari ini..."
2. Buatlah laporan singkat (maks 2-3 paragraf), gunakan bahasa natural layaknya chat WA. Sampaikan temuan pola jika ada dengan ramah dan solutif.
3. Jangan gunakan format markdown yang aneh-aneh (hindari bintang * di awal list).`;
        const { text } = await generateGeminiText(prompt, { timeoutMs: 12000, tag: 'Admin WA' });
        pesan = text.trim();
      } catch (e) {
        pesan = `Selamat ${waktu.toLowerCase()} Bapak/Ibu, berikut adalah rekap absensi harian ananda *${data.siswa.nama}* pada hari ini (${tanggalStr}):\n\n${listMasalah}\n\nMohon perhatian dan konfirmasinya ke pihak sekolah jika terdapat kekeliruan. Terima kasih.`;
      }

      sendWhatsAppMessage(data.siswa.no_hp_ortu, pesan, data.siswa.id);
      dikirim++;
    }

    res.json({
      success: true,
      message: `✅ Trigger berhasil! ${dikirim} pesan masuk antrian WA.`,
      total_siswa_bermasalah: Object.keys(absensiPerSiswa).length,
      total_dikirim: dikirim
    });
  } catch (error) {
    console.error('Trigger notifikasi error:', error);
    res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server' });
  }
});

// ============================================================
// ADINDA JOURNAL INTELLIGENCE MODULE (JIM) - Admin / Kurikulum
// ============================================================
const {
  analyzeJournalWithGemini,
  aggregateCurriculumInsights,
  ensureModeASuggestions
} = require('../utils/journalAnalystAI');

// GET: Analisis Jurnal Spesifik untuk Admin / Kurikulum
router.get('/jurnal/:id/analisis', authMiddleware, adminOnly, async (req, res) => {
  try {
    const jurnalId = req.params.id;
    const force = req.query.force === 'true';

    const jurnal = await Jurnal.findByPk(jurnalId, {
      include: [
        { model: Kelas, as: 'Kelas', attributes: ['nama'] },
        { model: Guru, as: 'Guru', attributes: ['nama', 'mapel', 'nip'] },
        {
          model: Absensi,
          include: [{ model: Siswa, attributes: ['nama', 'nis'] }]
        }
      ]
    });

    if (!jurnal) {
      return res.status(404).json({ success: false, error: 'Jurnal tidak ditemukan.' });
    }

    if (!force && jurnal.ai_analisis) {
      return res.json({
        success: true,
        cached: true,
        data: ensureModeASuggestions(jurnal.ai_analisis, jurnal),
        jurnal_info: {
          id: jurnal.id,
          tanggal: jurnal.tanggal,
          guru: jurnal.Guru ? jurnal.Guru.nama : '-',
          mapel: jurnal.mata_pelajaran,
          kelas: jurnal.Kelas ? jurnal.Kelas.nama : '-',
          materi: jurnal.materi,
          catatan: jurnal.catatan
        }
      });
    }

    const studentNames = (jurnal.Absensis || []).map(a => a.Siswa ? a.Siswa.nama : null).filter(Boolean);
    const analysisResult = await analyzeJournalWithGemini(jurnal, { studentNames, force });

    try {
      jurnal.ai_analisis = analysisResult;
      await jurnal.save();
    } catch (saveErr) {
      console.warn('[JIM Admin] Gagal menyimpan ai_analisis:', saveErr.message);
    }

    await recordJurnalAnalysisLog({
      jurnalId: jurnal.id,
      analysisResult,
      pemicu: force ? 'admin_analisis_ulang' : 'admin_analisis',
      userId: req.user.id,
      userRole: req.user.role || 'admin'
    });

    res.json({
      success: true,
      cached: false,
      data: analysisResult,
      jurnal_info: {
        id: jurnal.id,
        tanggal: jurnal.tanggal,
        guru: jurnal.Guru ? jurnal.Guru.nama : '-',
        mapel: jurnal.mata_pelajaran,
        kelas: jurnal.Kelas ? jurnal.Kelas.nama : '-',
        materi: jurnal.materi,
        catatan: jurnal.catatan
      }
    });
  } catch (error) {
    console.error('[JIM Admin Analisis Error]:', error);
    res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server' });
  }
});

// POST: Trigger Analisis Ulang Jurnal oleh Admin
router.post('/jurnal/:id/analisis', authMiddleware, adminOnly, async (req, res) => {
  try {
    const jurnalId = req.params.id;
    const jurnal = await Jurnal.findByPk(jurnalId, {
      include: [
        { model: Kelas, as: 'Kelas', attributes: ['nama'] },
        { model: Guru, as: 'Guru', attributes: ['nama', 'mapel', 'nip'] },
        {
          model: Absensi,
          include: [{ model: Siswa, attributes: ['nama', 'nis'] }]
        }
      ]
    });

    if (!jurnal) {
      return res.status(404).json({ success: false, error: 'Jurnal tidak ditemukan.' });
    }

    const studentNames = (jurnal.Absensis || []).map(a => a.Siswa ? a.Siswa.nama : null).filter(Boolean);
    const analysisResult = await analyzeJournalWithGemini(jurnal, { studentNames, force: true });

    try {
      jurnal.ai_analisis = analysisResult;
      await jurnal.save();
    } catch (saveErr) {
      console.warn('[JIM Admin] Gagal menyimpan ai_analisis:', saveErr.message);
    }

    await recordJurnalAnalysisLog({
      jurnalId: jurnal.id,
      analysisResult,
      pemicu: 'admin_analisis_ulang',
      userId: req.user.id,
      userRole: req.user.role || 'admin'
    });

    res.json({
      success: true,
      data: analysisResult
    });
  } catch (error) {
    console.error('[JIM Admin Re-Analisis Error]:', error);
    res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server' });
  }
});

// GET: Log Sistem Analisis Jurnal (JIM)
router.get('/jurnal-analisis-log', authMiddleware, adminOnly, async (req, res) => {
  try {
    const limitRaw = parseInt(req.query.limit, 10);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 200) : 50;
    const offsetRaw = parseInt(req.query.offset, 10);
    const offset = Number.isFinite(offsetRaw) && offsetRaw > 0 ? offsetRaw : 0;

    const where = {};
    const jurnalId = Number(req.query.jurnal_id);
    if (req.query.jurnal_id && Number.isFinite(jurnalId)) where.jurnal_id = jurnalId;
    if (req.query.mode) where.mode = String(req.query.mode);
    if (req.query.level) where.level_kekayaan = String(req.query.level);
    if (req.query.pemicu) where.pemicu = String(req.query.pemicu);
    if (req.query.fallback !== undefined && req.query.fallback !== '') {
      const raw = String(req.query.fallback).toLowerCase();
      if (['true', '1', 'ya', 'yes'].includes(raw)) where.is_fallback = true;
      else if (['false', '0', 'tidak', 'no'].includes(raw)) where.is_fallback = false;
    }

    const fallbackCountQuery = where.is_fallback === false
      ? Promise.resolve(0)
      : JurnalAnalisisLog.count({ where: { ...where, is_fallback: true } });

    const [rows, total, fallbackTotal, avgRow, totalKeseluruhan] = await Promise.all([
      JurnalAnalisisLog.findAll({
        where,
        order: [['createdAt', 'DESC'], ['id', 'DESC']],
        limit,
        offset,
        include: [{
          model: Jurnal,
          as: 'Jurnal',
          attributes: ['id', 'materi', 'mata_pelajaran', 'tanggal', 'guru_id', 'kelas_id'],
          include: [
            { model: Kelas, as: 'Kelas', attributes: ['nama'] },
            { model: Guru, as: 'Guru', attributes: ['nama'] }
          ]
        }]
      }),
      JurnalAnalisisLog.count({ where }),
      fallbackCountQuery,
      JurnalAnalisisLog.findOne({
        where,
        attributes: [[sequelize.fn('AVG', sequelize.col('waktu_pemrosesan_ms')), 'rata_rata']],
        raw: true
      }),
      JurnalAnalisisLog.count()
    ]);

    const rataRataRaw = avgRow ? Number(avgRow.rata_rata) : 0;
    const rataRata = Number.isFinite(rataRataRaw) ? Math.round(rataRataRaw) : 0;

    res.json({
      success: true,
      total,
      total_keseluruhan: totalKeseluruhan,
      limit,
      offset,
      ringkasan: {
        total,
        sukses: Math.max(0, total - fallbackTotal),
        fallback: fallbackTotal,
        rata_rata_waktu_ms: rataRata
      },
      data: rows
    });
  } catch (error) {
    console.error('[JIM Log List Error]:', error);
    res.status(500).json({ success: false, error: 'Gagal memuat log analisis jurnal' });
  }
});

// GET: Rangkuman Pedagogik Seluruh Jurnal untuk Kurikulum
router.get('/jurnal-pedagogik/overview', authMiddleware, adminOnly, async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 30;
    const jurnalList = await Jurnal.findAll({
      limit: limit,
      order: [['tanggal', 'DESC'], ['createdAt', 'DESC']],
      include: [
        { model: Guru, as: 'Guru', attributes: ['nama', 'mapel'] },
        { model: Kelas, as: 'Kelas', attributes: ['nama'] }
      ]
    });

    const insights = aggregateCurriculumInsights(jurnalList);

    res.json({
      success: true,
      data: insights
    });
  } catch (error) {
    console.error('[JIM Kurikulum Overview Error]:', error);
    res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server' });
  }
});

module.exports = router;
