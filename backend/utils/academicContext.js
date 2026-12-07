const { Siswa, Absensi, Jurnal, Kelas, GuruKelas, OrangTua, Nilai } = require('../models');
const { Op } = require('sequelize');
const { TTLCache } = require('./aiClient');

const accessibleSiswaCache = new TTLCache(200);

const QUERY_STOPWORDS = new Set([
  'kehadiran', 'absensi', 'absen', 'persentase', 'jurnal', 'materi', 'mapel',
  'mata', 'pelajaran', 'nilai', 'raport', 'rapor', 'keaktifan', 'perilaku',
  'catatan', 'terlambat', 'keterlambatan', 'alpa', 'alpha', 'izin', 'sakit',
  'hadir', 'bagaimana', 'gimana', 'kenapa', 'mengapa', 'berapa', 'apa', 'saja',
  'tolong', 'rangkum', 'ringkas', 'ringkasan', 'evaluasi', 'prestasi', 'rekap',
  'tampilkan', 'cek', 'lihat', 'info', 'informasi', 'data', 'siswa', 'anak',
  'ananda', 'nama', 'atas', 'untuk', 'dari', 'di', 'ke', 'dan', 'atau', 'yang',
  'apakah', 'ini', 'hari', 'minggu', 'bulan', 'kemarin', 'sekarang', 'terbaru',
  'terakhir', 'saya', 'bisa', 'minta', 'berikan', 'cari', 'seputar', 'tentang',
  'belajar', 'pembelajaran', 'kelas', 'sekolah', 'guru', 'kedisiplinan'
]);

function getKelasNama(siswa) {
  if (!siswa) return '-';
  return (siswa.Kela && siswa.Kela.nama) || (siswa.Kelas && siswa.Kelas.nama) || '-';
}

function normalizeSearchText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractCandidateNameTokens(message) {
  const normalized = normalizeSearchText(message);
  if (!normalized) return [];
  return normalized
    .split(' ')
    .filter(token => token.length >= 2 && !QUERY_STOPWORDS.has(token));
}

async function getAccessibleSiswaList(userId, userRole, limit = 200) {
  const cacheKey = `acc:${userRole}:${userId}:${limit}`;
  const cached = accessibleSiswaCache.get(cacheKey);
  if (cached) return cached;

  const baseInclude = [{ model: Kelas, attributes: ['id', 'nama'] }];
  let result = [];

  if (userRole === 'admin') {
    result = await Siswa.findAll({
      attributes: ['id', 'nama', 'nis', 'kelas_id'],
      include: baseInclude,
      order: [['nama', 'ASC']],
      limit
    });
  } else if (userRole === 'guru') {
    const guruKelas = await GuruKelas.findAll({
      where: { guru_id: userId },
      attributes: ['kelas_id'],
      raw: true
    });
    const kelasIds = [...new Set(guruKelas.map(gk => gk.kelas_id).filter(Boolean))];
    if (kelasIds.length > 0) {
      result = await Siswa.findAll({
        where: {
          kelas_id: { [Op.in]: kelasIds },
          status: { [Op.ne]: 'nonaktif' }
        },
        attributes: ['id', 'nama', 'nis', 'kelas_id'],
        include: baseInclude,
        order: [['nama', 'ASC']],
        limit
      });
    } else {
      // Guru belum memiliki penugasan kelas: jangan tampilkan daftar kosong,
      // konsisten dengan endpoint /guru/kelas yang fallback ke seluruh kelas.
      result = await Siswa.findAll({
        where: { status: { [Op.ne]: 'nonaktif' } },
        attributes: ['id', 'nama', 'nis', 'kelas_id'],
        include: baseInclude,
        order: [['nama', 'ASC']],
        limit
      });
    }
  } else if (userRole === 'ortu') {
    const ortuSiswa = await OrangTua.findOne({
      where: { id: userId },
      include: [{
        model: Siswa,
        attributes: ['id', 'nama', 'nis', 'kelas_id'],
        include: baseInclude
      }]
    });
    result = (ortuSiswa && ortuSiswa.Siswas) ? ortuSiswa.Siswas : [];
  }

  accessibleSiswaCache.set(cacheKey, result, 60 * 1000);
  return result;
}

/**
 * Mencari siswa berdasarkan nama atau NIS dari daftar yang dapat diakses user,
 * serta mengembalikan kandidat saran bila tidak cocok persis.
 */
async function resolveSiswaFromMessage(queryText, userId, userRole) {
  const tokens = extractCandidateNameTokens(queryText);
  const normalizedQuery = normalizeSearchText(tokens.join(' ') || queryText);

  if (!normalizedQuery || tokens.length === 0) {
    return { status: 'no_query', siswa: null, candidates: [], queryText: '' };
  }

  const accessibleList = await getAccessibleSiswaList(userId, userRole, 500);

  const scoreMatches = (list) => {
    const scored = [];
    for (const s of list) {
      const namaNorm = normalizeSearchText(s.nama);
      const nisNorm = normalizeSearchText(s.nis);
      const namaWords = namaNorm.split(' ').filter(Boolean);

      if (nisNorm && (nisNorm === normalizedQuery || tokens.includes(nisNorm))) {
        scored.push({ siswa: s, score: 100, exact: true });
        continue;
      }

      if (namaNorm === normalizedQuery) {
        scored.push({ siswa: s, score: 95, exact: true });
        continue;
      }

      if (namaNorm.includes(normalizedQuery)) {
        scored.push({ siswa: s, score: 85, exact: true });
        continue;
      }

      let matchedTokens = 0;
      for (const tok of tokens) {
        const wordMatch = namaWords.some(w => w === tok || w.startsWith(tok) || w.includes(tok));
        if (wordMatch) matchedTokens++;
      }

      if (matchedTokens > 0) {
        const allTokensMatched = matchedTokens === tokens.length;
        const score = allTokensMatched ? 70 + matchedTokens : 30 + matchedTokens * 10;
        scored.push({ siswa: s, score, exact: allTokensMatched });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored;
  };

  const accessibleScored = scoreMatches(accessibleList);
  const exactMatches = accessibleScored.filter(m => m.exact);

  if (exactMatches.length === 1) {
    return { status: 'found', siswa: exactMatches[0].siswa, candidates: [], queryText: tokens.join(' ') };
  }

  if (exactMatches.length > 1) {
    return {
      status: 'ambiguous',
      siswa: null,
      candidates: exactMatches.slice(0, 5).map(m => m.siswa),
      queryText: tokens.join(' ')
    };
  }

  if (accessibleScored.length > 0) {
    return {
      status: 'suggestions',
      siswa: null,
      candidates: accessibleScored.slice(0, 5).map(m => m.siswa),
      queryText: tokens.join(' ')
    };
  }

  // Untuk guru, cek apakah siswa sebenarnya ada di kelas lain
  if (userRole === 'guru') {
    const globalMatches = await Siswa.findAll({
      where: {
        [Op.or]: tokens.map(tok => ({ nama: { [Op.like]: `%${tok}%` } }))
      },
      attributes: ['id', 'nama'],
      limit: 3
    });
    if (globalMatches.length > 0) {
      return {
        status: 'no_access',
        siswa: null,
        candidates: accessibleList.slice(0, 5),
        queryText: tokens.join(' ')
      };
    }
  }

  return {
    status: 'not_found',
    siswa: null,
    candidates: accessibleList.slice(0, 5),
    queryText: tokens.join(' ')
  };
}

/**
 * Mencari siswa berdasarkan nama (fuzzy match) atau ID
 */
async function findSiswaByNameOrId(nama, userId, userRole) {
  if (!nama || nama.trim() === '') {
    return null;
  }

  const whereClause = {
    nama: { [Op.like]: `%${nama}%` }
  };

  const siswa = await Siswa.findAll({
    where: whereClause,
    include: [{ model: Kelas, attributes: ['nama'] }],
    limit: 5
  });

  return siswa;
}

/**
 * Memverifikasi apakah user memiliki akses ke data siswa berdasarkan role
 */
async function verifySiswaAccess(siswaId, userId, userRole) {
  const siswa = await Siswa.findByPk(siswaId, {
    include: [{ model: Kelas, attributes: ['id', 'nama'] }]
  });

  if (!siswa) {
    return { hasAccess: false, siswa: null, error: 'Siswa tidak ditemukan' };
  }

  switch (userRole) {
    case 'admin':
      return { hasAccess: true, siswa, error: null };

    case 'ortu': {
      const ortuSiswa = await OrangTua.findOne({
        where: { id: userId },
        include: [{
          model: Siswa,
          where: { id: siswaId },
          attributes: ['id']
        }]
      });
      if (!ortuSiswa || ortuSiswa.Siswas.length === 0) {
        return { hasAccess: false, siswa, error: 'Anda tidak memiliki akses ke data anak ini' };
      }
      return { hasAccess: true, siswa, error: null };
    }

    case 'guru': {
      const totalAssigned = await GuruKelas.count({ where: { guru_id: userId } });
      if (totalAssigned === 0) {
        // Guru tanpa penugasan GuruKelas: izinkan (konsisten dengan fallback kelas).
        return { hasAccess: true, siswa, error: null };
      }
      const guruKelas = await GuruKelas.findOne({
        where: {
          guru_id: userId,
          kelas_id: siswa.kelas_id
        },
        attributes: ['id']
      });
      if (!guruKelas) {
        return { hasAccess: false, siswa, error: 'Anda tidak mengajar kelas siswa ini' };
      }
      return { hasAccess: true, siswa, error: null };
    }

    default:
      return { hasAccess: false, siswa, error: 'Role tidak valid' };
  }
}

/**
 * Mengambil data keaktifan siswa selama 7 hari terakhir
 * Menggabungkan absensi dan jurnal
 */
async function getSiswaWeeklyActivity(siswaId) {
  const today = new Date();
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(today.getDate() - 7);

  const jurnalInclude = [{
    model: Jurnal,
    attributes: [
      'id', 'tanggal', 'jam_mulai', 'jam_selesai',
      'mata_pelajaran', 'materi', 'catatan',
      'status_masuk', 'menit_keterlambatan'
    ],
    include: [{
      model: Kelas,
      as: 'Kelas',
      attributes: ['nama']
    }]
  }];

  const [absensi, nilaiList] = await Promise.all([
    Absensi.findAll({
      where: {
        siswa_id: siswaId,
        createdAt: { [Op.between]: [sevenDaysAgo, today] }
      },
      include: jurnalInclude,
      order: [['createdAt', 'DESC']]
    }),
    Nilai.findAll({
      where: { siswa_id: siswaId },
      order: [['tanggal', 'DESC'], ['createdAt', 'DESC']],
      limit: 10
    }).catch((err) => {
      console.warn('[academicContext] Gagal mengambil nilai:', err.message);
      return [];
    })
  ]);

  // Jika tidak ada data dalam 7 hari terakhir, ambil data terbaru (maksimal 10)
  let dataToUse = absensi;
  let infoNote = '';
  if (absensi.length === 0) {
    dataToUse = await Absensi.findAll({
      where: { siswa_id: siswaId },
      include: jurnalInclude,
      order: [['createdAt', 'DESC']],
      limit: 10
    });
    infoNote = '\nCatatan: Tidak ada data keaktifan dalam 7 hari terakhir. Data di bawah adalah data keaktifan terbaru yang tersedia.';
  }

  return { absensi: dataToUse, infoNote, nilai: nilaiList };
}

/**
 * Membuat teks konteks akademik untuk AI
 */
function buildAcademicContext(siswa, absensiData, infoNote = '', nilaiData = []) {
  const lines = [];
  lines.push(`=== DATA AKADEMIK SISWA ===`);
  lines.push(`Nama: ${siswa.nama}`);
  lines.push(`NIS: ${siswa.nis}`);
  lines.push(`Kelas: ${getKelasNama(siswa)}`);
  lines.push(`\nData keaktifan belajar:${infoNote}`);
  lines.push('');

  if (!absensiData || absensiData.length === 0) {
    lines.push('Tidak ada data keaktifan absensi yang ditemukan.');
  } else {
    let hadir = 0, izin = 0, sakit = 0, alpha = 0;
    const mapelSet = new Set();

    absensiData.forEach((a, idx) => {
      const j = a.Jurnal || {};
      const tgl = j.tanggal ? new Date(j.tanggal).toLocaleDateString('id-ID', {
        weekday: 'short', day: 'numeric', month: 'short'
      }) : 'Tanggal tidak diketahui';
      const status = a.status || 'tidak diketahui';
      const mapel = j.mata_pelajaran || '-';
      const materi = j.materi || '-';
      const catatan = j.catatan || '-';
      const statusMasuk = j.status_masuk || '-';
      const menitTerlambat = j.menit_keterlambatan || 0;

      if (status === 'hadir') hadir++;
      else if (status === 'izin') izin++;
      else if (status === 'sakit') sakit++;
      else if (status === 'tanpa_ket' || status === 'alpa') alpha++;
      if (mapel !== '-') mapelSet.add(mapel);

      lines.push(`${idx + 1}. ${tgl} | ${mapel} | Status: ${status} | Materi: ${materi} | Kedatangan: ${statusMasuk} (${menitTerlambat} menit terlambat) | Catatan Guru: ${catatan}`);
    });

    const total = absensiData.length;
    const persentase = total > 0 ? Math.round((hadir / total) * 100) : 0;

    lines.push('');
    lines.push(`=== RINGKASAN KEHADIRAN ===`);
    lines.push(`Total pertemuan: ${total}`);
    lines.push(`Persentase Kehadiran: ${persentase}%`);
    lines.push(`Hadir: ${hadir}, Izin: ${izin}, Sakit: ${sakit}, Alpha/Tanpa Keterangan: ${alpha}`);
    lines.push(`Mata pelajaran yang diikuti: ${Array.from(mapelSet).join(', ') || '-'}`);
  }

  // Tambahkan konteks nilai siswa
  lines.push('');
  lines.push(`=== DATA NILAI SISWA ===`);
  if (!nilaiData || nilaiData.length === 0) {
    lines.push('Belum ada data nilai tercatat untuk siswa ini.');
  } else {
    nilaiData.forEach((n, idx) => {
      const tgl = n.tanggal ? new Date(n.tanggal).toLocaleDateString('id-ID') : '-';
      lines.push(`${idx + 1}. Mapel: ${n.mata_pelajaran} | Nilai: ${n.nilai} | Keterangan: ${n.keterangan || '-'} | Tanggal: ${tgl}`);
    });
  }

  return lines.join('\n');
}

module.exports = {
  getKelasNama,
  getAccessibleSiswaList,
  resolveSiswaFromMessage,
  findSiswaByNameOrId,
  verifySiswaAccess,
  getSiswaWeeklyActivity,
  buildAcademicContext
};