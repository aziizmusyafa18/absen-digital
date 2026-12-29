const express = require('express');
const { Siswa, Kelas, Absensi, Jurnal } = require('../models');
const { Op } = require('sequelize');
const { publicSearchLimiter } = require('../middleware/rateLimit');
const { signPublicStudentToken } = require('../utils/authTokens');
const router = express.Router();

const NIS_PATTERN = /^[A-Za-z0-9][A-Za-z0-9.\-]{3,29}$/;

// Pencarian publik ala PDDIKTI: hanya berdasarkan NIS exact (bukan wildcard nama),
// mengembalikan data minimal + token siswa bertanda tangan untuk chatbot publik.
router.get('/search/:query', publicSearchLimiter, async (req, res) => {
  try {
    const query = String(req.params.query || '').trim();

    if (!NIS_PATTERN.test(query)) {
      return res.status(400).json({ error: 'Format NIS tidak valid. Masukkan NIS lengkap siswa.' });
    }

    const siswa = await Siswa.findOne({
      where: { nis: query, status: 'aktif' },
      attributes: ['id', 'nama', 'nis'],
      include: [{
        model: Kelas,
        attributes: ['nama']
      }]
    });

    if (!siswa) {
      return res.status(404).json({ error: 'Siswa tidak ditemukan' });
    }

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

    const allAbsensi = await Absensi.findAll({
      where: { siswa_id: siswa.id },
      include: [{
        model: Jurnal,
        where: {
          tanggal: {
            [Op.between]: [startOfMonth, endOfMonth]
          }
        },
        attributes: ['tanggal', 'mata_pelajaran'],
        include: [{
          model: Kelas,
          as: 'Kelas',
          attributes: ['nama']
        }]
      }],
      order: [[Jurnal, 'tanggal', 'DESC'], [Jurnal, 'jam_mulai', 'DESC']]
    });

    const hadir = allAbsensi.filter(a => a.status === 'hadir').length;
    const izin = allAbsensi.filter(a => a.status === 'izin').length;
    const sakit = allAbsensi.filter(a => a.status === 'sakit').length;
    const alpha = allAbsensi.filter(a => a.status === 'tanpa_ket').length;

    const riwayat = allAbsensi.slice(0, 20).map(absensi => ({
      tanggal: absensi.Jurnal ? absensi.Jurnal.tanggal : null,
      mapel: absensi.Jurnal ? absensi.Jurnal.mata_pelajaran : '-',
      status: absensi.status,
      kelas: absensi.Jurnal && absensi.Jurnal.Kelas ? absensi.Jurnal.Kelas.nama : '-'
    }));

    res.json({
      nama: siswa.nama,
      nis: siswa.nis,
      kelas: siswa.Kelas ? siswa.Kelas.nama : '-',
      hadir,
      izin,
      sakit,
      alpha,
      riwayat,
      student_token: signPublicStudentToken(siswa)
    });

  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({ error: 'Terjadi kesalahan saat mencari data siswa' });
  }
});

module.exports = router;
