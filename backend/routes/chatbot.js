const express = require('express');
const { optionalAuth } = require('../middleware/auth');
const { publicChatbotLimiter } = require('../middleware/rateLimit');
const { verifyPublicStudentToken } = require('../utils/authTokens');
const {
  Siswa,
  OrangTua,
  GuruKelas,
  Kelas,
  Absensi,
  Jurnal,
  Nilai
} = require('../models');
const { Op } = require('sequelize');
const { generateGeminiText, TTLCache } = require('../utils/aiClient');
const {
  getKelasNama,
  getAccessibleSiswaList,
  resolveSiswaFromMessage,
  verifySiswaAccess,
  getSiswaWeeklyActivity,
  buildAcademicContext
} = require('../utils/academicContext');

const router = express.Router();
const chatbotResponseCache = new TTLCache(300);
const siswaActivityCache = new TTLCache(200);

async function generateGeminiContent(prompt) {
  const { text } = await generateGeminiText(prompt, {
    timeoutMs: 6000,
    temperature: 0.3,
    maxOutputTokens: 700,
    tag: 'Chatbot'
  });
  return text;
}

/**
 * Bangun jawaban deterministik terstruktur dari data DB jika Gemini lambat/offline/gagal
 */
function buildDeterministicAcademicReply(siswaData, weeklyAbsensi, studentNilai, message) {
  const nama = siswaData.nama;
  const kelasNama = getKelasNama(siswaData);
  const lower = message.toLowerCase();

  let hadir = 0, izin = 0, sakit = 0, alpa = 0;
  const mapelSet = new Set();
  const materiList = [];
  const catatanList = [];

  (weeklyAbsensi || []).forEach((a) => {
    const j = a.Jurnal || {};
    if (a.status === 'hadir') hadir++;
    else if (a.status === 'izin') izin++;
    else if (a.status === 'sakit') sakit++;
    else if (a.status === 'tanpa_ket' || a.status === 'alpa') alpa++;

    if (j.mata_pelajaran) mapelSet.add(j.mata_pelajaran);
    if (j.materi) {
      materiList.push(`• **${j.mata_pelajaran || '-'}**: ${j.materi}`);
    }
    if (j.catatan && j.catatan.trim()) {
      catatanList.push(`• ${j.mata_pelajaran || '-'}: "${j.catatan.trim()}"`);
    }
  });

  const total = (weeklyAbsensi || []).length;
  const pct = total > 0 ? Math.round((hadir / total) * 100) : 0;

  if (/nilai|rapor|raport|ulangan|ujian|tugas/i.test(lower)) {
    if (!studentNilai || studentNilai.length === 0) {
      return `Belum ada data nilai yang tercatat di sistem untuk ananda **${nama}** (${kelasNama}).`;
    }
    const rows = studentNilai.slice(0, 8).map((n, i) =>
      `${i + 1}. **${n.mata_pelajaran}**: **${n.nilai}** (${n.keterangan || 'Evaluasi'})`
    ).join('\n');
    const avg = (studentNilai.reduce((s, n) => s + Number(n.nilai || 0), 0) / studentNilai.length).toFixed(1);
    return `Berikut ringkasan nilai terbaru ananda **${nama}** (${kelasNama}):\n\n${rows}\n\n📊 **Rata-rata**: ${avg} dari ${studentNilai.length} catatan nilai terakhir.`;
  }

  if (/pembelajaran|materi|jurnal|pelajaran/i.test(lower)) {
    if (materiList.length === 0) {
      return `Belum ada catatan jurnal pembelajaran terbaru untuk ananda **${nama}** (${kelasNama}).`;
    }
    return `Berikut ringkasan pembelajaran terbaru ananda **${nama}** (${kelasNama}):\n\n${materiList.slice(0, 6).join('\n')}${catatanList.length ? `\n\n📝 **Catatan Guru:**\n${catatanList.slice(0, 4).join('\n')}` : ''}`;
  }

  // Default ringkasan kehadiran & keaktifan
  if (total === 0) {
    return `Belum ada riwayat absensi terbaru yang tercatat untuk ananda **${nama}** (${kelasNama}).`;
  }

  return `Berikut ringkasan presensi & keaktifan ananda **${nama}** (${kelasNama}) berdasarkan ${total} sesi terakhir:\n\n` +
    `• **Hadir**: ${hadir} sesi (**${pct}%**)\n` +
    `• **Izin**: ${izin} sesi | **Sakit**: ${sakit} sesi | **Alpa**: ${alpa} sesi\n` +
    `• **Mapel tercatat**: ${Array.from(mapelSet).join(', ') || '-'}` +
    (catatanList.length ? `\n\n📝 **Catatan Kondisi Kelas Terbaru:**\n${catatanList.slice(0, 3).join('\n')}` : '');
}

/**
 * Query cepat khusus Guru/Admin untuk pertanyaan tingkat kelas atau daftar siswa berisiko
 */
async function handleGuruClassOverviewQuery(message, userId, userRole) {
  if (userRole !== 'guru' && userRole !== 'admin') return null;
  if (!/(berisiko|risiko|alpa|bolos|bermasalah|rekap\s*kelas|daftar\s*siswa|siapa\s+saja)/i.test(message)) {
    return null;
  }

  const accessibleSiswa = await getAccessibleSiswaList(userId, userRole, 200);
  if (!accessibleSiswa.length) {
    return {
      reply: 'Belum ada siswa pada kelas yang Anda ampu.',
      isAcademic: true,
      options: []
    };
  }

  const siswaIds = accessibleSiswa.map(s => s.id);
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - 28);
  startDate.setHours(0, 0, 0, 0);

  const recentAbsensi = await Absensi.findAll({
    where: { siswa_id: { [Op.in]: siswaIds } },
    attributes: ['siswa_id', 'status'],
    include: [{
      model: Jurnal,
      where: { tanggal: { [Op.gte]: startDate } },
      attributes: ['id']
    }],
    raw: true
  });

  const statsMap = new Map();
  for (const a of recentAbsensi) {
    if (!statsMap.has(a.siswa_id)) statsMap.set(a.siswa_id, { total: 0, hadir: 0, alpa: 0, izin: 0 });
    const st = statsMap.get(a.siswa_id);
    st.total++;
    if (a.status === 'hadir') st.hadir++;
    else if (a.status === 'tanpa_ket') st.alpa++;
    else if (a.status === 'izin') st.izin++;
  }

  const ranked = accessibleSiswa
    .map(s => {
      const st = statsMap.get(s.id) || { total: 0, hadir: 0, alpa: 0, izin: 0 };
      const pct = st.total > 0 ? Math.round((st.hadir / st.total) * 100) : 100;
      return {
        id: s.id,
        nama: s.nama,
        kelas: getKelasNama(s),
        total: st.total,
        alpa: st.alpa,
        pct
      };
    })
    .filter(s => s.alpa > 0 || (s.total >= 3 && s.pct < 80))
    .sort((a, b) => (b.alpa - a.alpa) || (a.pct - b.pct))
    .slice(0, 5);

  if (ranked.length === 0) {
    return {
      reply: 'Berdasarkan pantauan 4 minggu terakhir, seluruh siswa pada kelas yang Anda ampu memiliki tingkat kehadiran baik dan tidak ada catatan alpa menonjol.',
      isAcademic: true,
      options: accessibleSiswa.slice(0, 4).map(s => s.nama)
    };
  }

  const lines = ranked.map((s, idx) =>
    `${idx + 1}. **${s.nama}** (${s.kelas}) — Kehadiran **${s.pct}%**, Alpa **${s.alpa}x**`
  ).join('\n');

  return {
    reply: `Berikut daftar siswa yang memerlukan perhatian (4 minggu terakhir) pada kelas Anda:\n\n${lines}\n\nPilih nama siswa di bawah untuk melihat detail kehadiran, jurnal, atau nilainya:`,
    isAcademic: true,
    options: ranked.map(s => `Persentase kehadiran ${s.nama}`)
  };
}

const ACADEMIC_SYSTEM_PROMPT = `
Kamu adalah Asisten AI Akademik Sekolah ADINDA. Tugasmu adalah menjawab pertanyaan seputar akademik siswa, khususnya mengenai keaktifan belajar, kehadiran absensi, jurnal pembelajaran, catatan guru, dan nilai siswa.

ATURAN KETAT (HARUS DIPATUHI):
1. HANYA menjawab pertanyaan yang berkaitan dengan akademik dan kegiatan belajar di sekolah (absensi, nilai, jurnal, mata pelajaran, materi, kehadiran, kedisiplinan, perilaku belajar di kelas, evaluasi belajar, dll).
2. Jika pertanyaan di luar topik akademik sekolah (contoh: rekomendasi tempat wisata, liburan, resep masakan, cuaca, politik, hiburan, film, game, zodiak, atau topik umum non-sekolah lainnya), tolak dengan sopan SECARA PERSIS dengan kalimat berikut:

"Maaf, saya tidak dapat menjawab pertanyaan tersebut. Saya adalah Asisten AI Akademik yang hanya melayani pertanyaan seputar kegiatan akademik, absensi, jurnal pembelajaran, catatan guru, dan perkembangan belajar siswa di sekolah."

3. Jika pertanyaan seputar akademik namun data yang ditanyakan belum tersedia di konteks, sampaikan dengan jujur dan sopan bahwa data belum tercatat di sistem.
4. Gunakan bahasa Indonesia yang santun, jelas, terstruktur (gunakan bullet point atau penomoran jika relevan), dan mudah dipahami orang tua serta guru.
5. Bila pengguna menanyakan ringkasan pembelajaran, jabarkan mata pelajaran dan materi yang telah dipelajari.
6. Bila pengguna menanyakan kehadiran/persentase, jelaskan rincian hadir, izin, sakit, alpa, dan persentase kehadirannya.
7. Bila pengguna menanyakan keaktifan atau kedisiplinan, jelaskan status kedatangan siswa (apakah tepat waktu/terlambat) dan catatan penting dari guru kelas.
8. Bila pengguna menanyakan nilai, paparkan daftar nilai yang tercatat secara ringkas dan objektif.
`;

const PUBLIC_SYSTEM_PROMPT = `
Kamu adalah Asisten AI Portal Orang Tua Sekolah ADINDA.
Tugasmu HANYA menjawab pertanyaan seputar kehadiran dan kedisiplinan waktu datang siswa berdasarkan data yang diberikan.

ATURAN KETAT (HARUS DIPATUHI):
1. HANYA bahas kehadiran (hadir, izin, sakit, alpa, persentase) dan keterlambatan.
2. JANGAN membahas nilai, catatan guru, materi pelajaran, atau data siswa lain.
3. Jika pengguna meminta nilai atau catatan guru, tolak dengan sopan dan arahkan untuk menghubungi wali kelas.
4. Jika data belum tersedia, katakan dengan jujur bahwa data belum tercatat.
5. Jangan mengarang angka. Gunakan hanya angka dari konteks.
6. Gunakan bahasa Indonesia yang santun, ringkas, dan mudah dipahami orang tua.
`;

/**
 * Mengecek apakah pertanyaan di luar topik akademik berdasarkan kata kunci
 */
function isNonAcademicQuestion(message) {
  const nonAcademicKeywords = [
    // Wisata & Travel
    'wisata', 'liburan', 'tempat wisata', 'destinasi', 'hotel', 'pesawat', 'pantai', 'gunung', 'villa', 'travel',
    // Makanan & Kuliner
    'masakan', 'resep', 'makanan', 'minuman', 'kue', 'mie', 'nasi goreng', 'kuliner', 'restoran', 'cafe',
    // Cuaca
    'cuaca', 'temperatur', 'hujan', 'panas', 'prakiraan cuaca', 'iklim',
    // Politik
    'politik', 'pemilu', 'presiden', 'gubernur', 'partai', 'pilkada', 'menteri', 'dpr', 'caleg',
    // Hiburan
    'film', 'movie', 'cinema', 'bioskop', 'music', 'musik', 'lagu', 'chord', 'artis', 'celebritas', 'game', 'gaming',
    // Olahraga
    'sepakbola', 'sepak bola', 'basket', 'bulu tangkis', 'badminton', 'motogp', 'f1', 'liga inggris', 'liga champion',
    // Finansial umum
    'pinjol', 'pinjaman online', 'saham', 'crypto', 'kripto', 'bitcoin', 'trading', 'investasi',
    // Medis umum
    'obat', 'resep obat', 'gejala penyakit', 'rumah sakit',
    // Zodiak / Romance
    'zodiak', 'horoskop', 'ramalan', 'jodoh', 'pacar', 'cinta', 'lelucon', 'jokes'
  ];

  const academicKeywords = [
    'absensi', 'absen', 'kehadiran', 'jurnal', 'mata pelajaran', 'mapel',
    'materi', 'kelas', 'sekolah', 'siswa', 'guru', 'nilai', 'raport', 'pelajaran',
    'keaktifan', 'belajar', 'pertemuan', 'hadir', 'izin', 'alpha', 'alpa', 'sakit',
    'kondisi kelas', 'catatan', 'rata-rata', 'pertumbuhan', 'prestasi', 'keterlambatan',
    'terlambat', 'disiplin', 'perilaku', 'tugas', 'ulangan', 'ujian', 'adinda',
    'berisiko', 'risiko', 'peringatan', 'rekap'
  ];

  const lowerMsg = message.toLowerCase();
  const hasAcademic = academicKeywords.some(kw => lowerMsg.includes(kw));
  const hasNonAcademic = nonAcademicKeywords.some(kw => lowerMsg.includes(kw));

  if (hasNonAcademic && !hasAcademic) {
    return true;
  }

  return false;
}

/**
 * Mengecek apakah pesan berupa sapaan murni (tanpa pertanyaan akademik lanjutan)
 */
function isGreetingMessage(message) {
  const cleanMsg = message.trim().toLowerCase().replace(/[!?.,;:]/g, '');
  const greetingKeywords = [
    'halo', 'halo bot', 'halo ai', 'hai', 'hi', 'hey', 'hei',
    'assalamualaikum', 'assalamu alaikum', 'assalamu\'alaikum',
    'selamat pagi', 'selamat siang', 'selamat sore', 'selamat malam',
    'pagi', 'siang', 'sore', 'malam',
    'tes', 'test', 'ping', 'halo assalamualaikum'
  ];

  const words = cleanMsg.split(/\s+/);
  // Sapaan biasanya pendek (maksimal 4 kata)
  if (words.length <= 4) {
    const isGreetingWord = greetingKeywords.some(gw => cleanMsg === gw || cleanMsg.startsWith(gw + ' ') || cleanMsg.endsWith(' ' + gw));
    if (isGreetingWord) {
      // Pastikan bukan sapaan yang langsung bertanya akademik
      const hasSpecificAction = [
        'absensi', 'nilai', 'jurnal', 'kehadiran', 'keaktifan', 'bagaimana', 'rekap', 'berapa',
        'atas nama', 'nama', 'anak', 'siswa', 'tampilkan', 'lihat'
      ].some(k => cleanMsg.includes(k));

      return !hasSpecificAction;
    }
  }

  return false;
}

/**
 * Mengekstrak nama siswa dari pesan pengguna dengan berbagai variasi pola
 */
function extractSiswaName(message) {
  const patterns = [
    /atas\s+nama\s+(.+?)(?:\s+(?:tolong|berikan|minta|lihat|tampilkan|apakah|bagaimana|dan|untuk)|$)/i,
    /nama\s+siswa\s+(.+?)(?:\s+(?:tolong|berikan|minta|lihat|tampilkan|apakah|bagaimana|dan|untuk)|$)/i,
    /nama\s+anak\s+(.+?)(?:\s+(?:tolong|berikan|minta|lihat|tampilkan|apakah|bagaimana|dan|untuk)|$)/i,
    /nama\s+(.+?)(?:\s+(?:tolong|berikan|minta|lihat|tampilkan|apakah|bagaimana|dan|untuk)|$)/i,
    /siswa\s+(.+?)(?:\s+(?:tolong|berikan|minta|lihat|tampilkan|apakah|bagaimana|dan|untuk)|$)/i,
    /ananda\s+(.+?)(?:\s+(?:tolong|berikan|minta|lihat|tampilkan|apakah|bagaimana|dan|untuk)|$)/i,
    /anak\s+(.+?)(?:\s+(?:tolong|berikan|minta|lihat|tampilkan|apakah|bagaimana|dan|untuk)|$)/i,
    /untuk\s+(.+?)(?:\s+(?:tolong|berikan|minta|lihat|tampilkan|apakah|bagaimana|dan)|$)/i
  ];

  for (const pattern of patterns) {
    const match = message.match(pattern);
    if (match && match[1]) {
      let name = match[1].trim();
      name = name.replace(/[,\.\?!]+$/, '');
      if (name.length >= 2) {
        return name;
      }
    }
  }

  return null;
}

/**
 * Mengecek apakah pesan mengandung pertanyaan spesifik seputar akademik
 */
function isSpecificQuery(message) {
  const queryRegex = /(kehadiran|absensi|absen|persentase|jurnal|materi|mapel|mata\s+pelajaran|nilai|raport|keaktifan|perilaku|catatan|terlambat|alpa|izin|sakit|hadir|bagaimana|gimana|kenapa|mengapa|berapa|apa\s+saja|tolong|rangkum|ringkas|evaluasi|prestasi|rekap|tampilkan|cek|lihat|info|berisiko|risiko)/i;
  return queryRegex.test(message);
}

function formatTanggalSingkat(value) {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function buildPublicAttendanceStats(absensiList) {
  let hadir = 0, izin = 0, sakit = 0, alpa = 0, terlambat = 0;
  const alpaPerMapel = {};

  (absensiList || []).forEach((a) => {
    if (a.status === 'hadir') hadir++;
    else if (a.status === 'izin') izin++;
    else if (a.status === 'sakit') sakit++;
    else if (a.status === 'tanpa_ket' || a.status === 'alpa') alpa++;

    const jurnal = a.Jurnal || {};
    if (jurnal.status_masuk === 'terlambat') terlambat++;
    if ((a.status === 'tanpa_ket' || a.status === 'alpa') && jurnal.mata_pelajaran) {
      alpaPerMapel[jurnal.mata_pelajaran] = (alpaPerMapel[jurnal.mata_pelajaran] || 0) + 1;
    }
  });

  const total = (absensiList || []).length;
  const persentase = total > 0 ? Math.round((hadir / total) * 100) : 0;
  return { total, hadir, izin, sakit, alpa, terlambat, persentase, alpaPerMapel };
}

function buildPublicAttendanceContext(siswaData, absensiList) {
  const nama = siswaData.nama;
  const kelasNama = getKelasNama(siswaData);
  const stats = buildPublicAttendanceStats(absensiList);
  const mapelAlpa = Object.entries(stats.alpaPerMapel)
    .map(([mapel, jumlah]) => `${mapel} (${jumlah}x)`)
    .join(', ') || '-';

  const recent = (absensiList || []).slice(0, 8).map((a) => {
    const jurnal = a.Jurnal || {};
    const status = a.status === 'tanpa_ket' ? 'alpa' : a.status;
    return `- ${formatTanggalSingkat(jurnal.tanggal)} | ${jurnal.mata_pelajaran || '-'} | ${status}`;
  });

  return [
    `Data kehadiran 30 hari terakhir ananda ${nama} (${kelasNama}):`,
    `- Total sesi tercatat: ${stats.total}`,
    `- Hadir: ${stats.hadir} sesi`,
    `- Izin: ${stats.izin} sesi`,
    `- Sakit: ${stats.sakit} sesi`,
    `- Alpa/Tanpa Keterangan: ${stats.alpa} sesi`,
    `- Persentase kehadiran: ${stats.persentase}%`,
    `- Keterlambatan: ${stats.terlambat} sesi`,
    `- Alpa per mata pelajaran: ${mapelAlpa}`,
    recent.length ? `\nRiwayat terakhir:\n${recent.join('\n')}` : ''
  ].filter(Boolean).join('\n');
}

function buildDeterministicPublicReply(siswaData, absensiList, message) {
  const nama = siswaData.nama;
  const kelasNama = getKelasNama(siswaData);
  const stats = buildPublicAttendanceStats(absensiList);

  if (stats.total === 0) {
    return `Belum ada riwayat absensi 30 hari terakhir yang tercatat untuk ananda **${nama}** (${kelasNama}).`;
  }

  const lower = message.toLowerCase();
  const mapelAlpa = Object.entries(stats.alpaPerMapel)
    .map(([mapel, jumlah]) => `• ${mapel}: ${jumlah}x alpa`)
    .join('\n');

  if (/terlambat|disiplin|datang|jam/i.test(lower)) {
    return `Kedisiplinan waktu datang ananda **${nama}** (${kelasNama}) dari ${stats.total} sesi terakhir:\n\n` +
      `• Tepat waktu: ${stats.total - stats.terlambat} sesi\n` +
      `• Terlambat: ${stats.terlambat} sesi`;
  }

  if (/alpa|alpha|bolos|tidak hadir/i.test(lower)) {
    return `Rekap ketidakhadiran ananda **${nama}** (${kelasNama}) dari ${stats.total} sesi terakhir:\n\n` +
      `• Alpa/Tanpa Keterangan: ${stats.alpa} sesi\n` +
      `• Izin: ${stats.izin} sesi | Sakit: ${stats.sakit} sesi\n` +
      (mapelAlpa ? `\nRincian alpa per mata pelajaran:\n${mapelAlpa}` : '\nTidak ada catatan alpa per mata pelajaran.');
  }

  return `Ringkasan kehadiran ananda **${nama}** (${kelasNama}) dari ${stats.total} sesi terakhir:\n\n` +
    `• Hadir: ${stats.hadir} sesi (**${stats.persentase}%**)\n` +
    `• Izin: ${stats.izin} sesi | Sakit: ${stats.sakit} sesi | Alpa: ${stats.alpa} sesi\n` +
    `• Terlambat: ${stats.terlambat} sesi`;
}

async function handlePublicAsk(req, res, reqStartedAt) {
  const { message, student_token } = req.body || {};

  if (typeof message !== 'string' || message.trim() === '') {
    return res.status(400).json({ error: 'Pesan tidak boleh kosong' });
  }

  const trimmedMsg = message.trim();

  if (isNonAcademicQuestion(trimmedMsg)) {
    return res.json({
      reply: 'Maaf, saya tidak dapat menjawab pertanyaan tersebut. Saya adalah Asisten AI Portal Orang Tua yang hanya melayani pertanyaan seputar kehadiran dan kedisiplinan siswa.',
      isAcademic: false,
      response_time_ms: Date.now() - reqStartedAt
    });
  }

  if (/(nilai|raport|rapor|catatan\s+guru|materi\s+pelajaran|materi\s+belajar)/i.test(trimmedMsg)) {
    return res.json({
      reply: 'Maaf, portal orang tua hanya menampilkan informasi kehadiran. Untuk nilai dan catatan guru, silakan hubungi wali kelas.',
      isAcademic: true,
      refused: true,
      response_time_ms: Date.now() - reqStartedAt
    });
  }

  if (!student_token) {
    return res.json({
      reply: 'Silakan cari data siswa terlebih dahulu pada kolom pencarian, lalu tanyakan kehadirannya kepada saya.',
      isAcademic: true,
      needStudent: true,
      response_time_ms: Date.now() - reqStartedAt
    });
  }

  let siswaId;
  try {
    const tokenPayload = verifyPublicStudentToken(student_token);
    siswaId = parseInt(tokenPayload.siswa_id, 10);
    if (!siswaId) throw new Error('invalid siswa id');
  } catch (tokenError) {
    return res.status(401).json({
      error: 'Sesi pencarian siswa tidak valid atau sudah berakhir. Silakan cari ulang data siswa.',
      code: 'INVALID_STUDENT_TOKEN'
    });
  }

  const siswaData = await Siswa.findOne({
    where: { id: siswaId, status: 'aktif' },
    include: [{ model: Kelas, attributes: ['id', 'nama'] }]
  });

  if (!siswaData) {
    return res.status(404).json({ error: 'Data siswa tidak ditemukan.' });
  }

  const kelasNama = getKelasNama(siswaData);
  const menuOptions = [
    `Persentase kehadiran ${siswaData.nama}`,
    `Riwayat alpa ${siswaData.nama}`,
    `Apakah ${siswaData.nama} sering terlambat?`
  ];

  if (isGreetingMessage(trimmedMsg) || !isSpecificQuery(trimmedMsg)) {
    return res.json({
      reply: `Halo Bapak/Ibu! Saya Asisten AI Portal Orang Tua untuk **${siswaData.nama}** (${kelasNama}). Saya dapat membantu informasi kehadiran: hadir, izin, sakit, alpa, persentase kehadiran, dan keterlambatan.`,
      isAcademic: true,
      isGreeting: true,
      siswa: {
        nama: siswaData.nama,
        nis: siswaData.nis,
        kelas: kelasNama
      },
      options: menuOptions,
      response_time_ms: Date.now() - reqStartedAt
    });
  }

  const responseCacheKey = `resp:public:${siswaId}:${trimmedMsg.toLowerCase()}`;
  const cachedResp = chatbotResponseCache.get(responseCacheKey);
  if (cachedResp) {
    return res.json({
      ...cachedResp,
      cached: true,
      response_time_ms: Date.now() - reqStartedAt
    });
  }

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - 30);
  startDate.setHours(0, 0, 0, 0);

  const absensiList = await Absensi.findAll({
    where: { siswa_id: siswaId },
    include: [{
      model: Jurnal,
      where: { tanggal: { [Op.gte]: startDate } },
      attributes: ['id', 'tanggal', 'mata_pelajaran', 'jam_mulai', 'jam_selesai', 'status_masuk', 'menit_keterlambatan'],
      required: true
    }],
    order: [[Jurnal, 'tanggal', 'DESC']],
    limit: 60
  });

  const publicContext = buildPublicAttendanceContext(siswaData, absensiList);
  const fullPrompt = `${PUBLIC_SYSTEM_PROMPT}

${publicContext}

Pertanyaan pengguna: ${trimmedMsg}`;

  let aiReply = '';
  let source = 'gemini';
  try {
    aiReply = await generateGeminiContent(fullPrompt);
  } catch (aiErr) {
    console.warn('[Chatbot publik] Gemini gagal/timeout, memakai fallback deterministik:', aiErr.message);
    aiReply = buildDeterministicPublicReply(siswaData, absensiList, trimmedMsg);
    source = 'deterministic-fallback';
  }

  const payload = {
    reply: aiReply,
    isAcademic: true,
    source,
    siswa: {
      nama: siswaData.nama,
      nis: siswaData.nis,
      kelas: kelasNama
    }
  };

  chatbotResponseCache.set(responseCacheKey, payload, 45 * 1000);

  return res.json({
    ...payload,
    cached: false,
    response_time_ms: Date.now() - reqStartedAt
  });
}

// POST /api/chatbot/ask
router.post('/ask', optionalAuth, publicChatbotLimiter, async (req, res) => {
  const reqStartedAt = Date.now();
  try {
    if (!req.user) {
      return await handlePublicAsk(req, res, reqStartedAt);
    }

    const { message, siswa_id } = req.body;
    const userId = req.user.id;
    const userRole = req.user.role;

    if (typeof message !== 'string' || message.trim() === '') {
      return res.status(400).json({ error: 'Pesan tidak boleh kosong' });
    }

    const trimmedMsg = message.trim();

    // 1. Cek apakah pertanyaan di luar topik akademik
    if (isNonAcademicQuestion(trimmedMsg)) {
      return res.json({
        reply: 'Maaf, saya tidak dapat menjawab pertanyaan tersebut. Saya adalah Asisten AI Akademik yang hanya melayani pertanyaan seputar kegiatan akademik, absensi, jurnal pembelajaran, catatan guru, dan perkembangan belajar siswa di sekolah.',
        isAcademic: false,
        response_time_ms: Date.now() - reqStartedAt
      });
    }

    // 2. Cek apakah pesan berupa sapaan murni
    if (isGreetingMessage(trimmedMsg)) {
      if (userRole === 'ortu') {
        const ortuSiswa = await OrangTua.findOne({
          where: { id: userId },
          include: [{
            model: Siswa,
            attributes: ['id', 'nama', 'nis'],
            include: [{ model: Kelas, attributes: ['nama'] }]
          }]
        });

        if (ortuSiswa && ortuSiswa.Siswas && ortuSiswa.Siswas.length > 0) {
          const anak = ortuSiswa.Siswas[0];
          const kelasNama = getKelasNama(anak);
          return res.json({
            reply: `Halo Bapak/Ibu! Selamat datang di **Asisten AI Akademik Sekolah ADINDA** 👋\n\nSaya siap membantu Anda memantau perkembangan belajar ananda **${anak.nama}** (Kelas: ${kelasNama}, NIS: ${anak.nis}).\n\nBerikut beberapa opsi informasi yang dapat Anda tanyakan:\n1. 📋 **Ringkasan Pembelajaran**: Materi belajar dan jurnal kelas ananda.\n2. 📊 **Persentase Kehadiran**: Rekapitulasi absensi hadir, izin, sakit, dan alpa.\n3. 🌟 **Ringkasan Keaktifan**: Kedisiplinan jam kedatangan dan catatan keaktifan guru.\n4. 📝 **Informasi Nilai**: Capaian belajar dan catatan evaluasi materi.\n\nSilakan ketik pertanyaan Anda, atau pilih opsi di bawah ini:`,
            isAcademic: true,
            isGreeting: true,
            siswa: {
              id: anak.id,
              nama: anak.nama,
              nis: anak.nis,
              kelas: kelasNama
            },
            options: [
              `Ringkasan pembelajaran ${anak.nama}`,
              `Persentase kehadiran ${anak.nama}`,
              `Ringkasan keaktifan ${anak.nama}`,
              `Lihat nilai ${anak.nama}`
            ],
            response_time_ms: Date.now() - reqStartedAt
          });
        }
      }

      // Greeting untuk Guru atau Admin (atau Ortu tanpa data anak)
      const roleTitle = userRole === 'guru' ? 'Bapak/Ibu Guru' : (userRole === 'admin' ? 'Bapak/Ibu Admin' : 'Bapak/Ibu');
      const sampleSiswa = (userRole === 'guru' || userRole === 'admin')
        ? await getAccessibleSiswaList(userId, userRole, 4)
        : [];
      const exampleName = sampleSiswa.length > 0 ? sampleSiswa[0].nama : 'Nama Siswa';
      const firstWord = exampleName.split(' ')[0];
      const studentOptions = [
        ...(userRole === 'guru' ? ['Siapa siswa berisiko di kelas saya?'] : []),
        ...sampleSiswa.map(s => s.nama)
      ];

      return res.json({
        reply: `Halo ${roleTitle}! Selamat datang di **Asisten AI Akademik Sekolah ADINDA** 👋\n\nSaya siap membantu Anda menganalisis data akademik siswa secara cepat dan terintegrasi:\n1. 📋 **Ringkasan Pembelajaran & Jurnal**: Rangkuman materi mata pelajaran dan catatan mengajar.\n2. 📊 **Persentase & Rekap Kehadiran**: Tingkat kehadiran, sakit, izin, dan alpa siswa.\n3. 🌟 **Ringkasan Keaktifan Belajar**: Ketepatan jam hadir dan evaluasi kedisiplinan siswa.\n4. 📝 **Informasi Nilai & Perkembangan**: Pemantauan hasil evaluasi belajar siswa.\n\n💡 **Cara Memulai:**\nCukup ketikkan **nama siswa** yang ingin Anda periksa (contoh: *"${exampleName}"* atau *"Bagaimana kehadiran ${firstWord}?"*), atau pilih salah satu opsi di bawah ini:`,
        isAcademic: true,
        isGreeting: true,
        options: studentOptions,
        response_time_ms: Date.now() - reqStartedAt
      });
    }

    // 3. Tentukan siswa yang ditanyakan
    let targetSiswaId = siswa_id ? parseInt(siswa_id) : null;
    const siswaNameFromMessage = extractSiswaName(trimmedMsg);
    let siswaData = null;

    // Jika tidak eksplisit menyebut nama siswa baru, coba resolve nama dari pesan dulu;
    // jika tidak ketemu di pesan tapi punya targetSiswaId konteks, pakai targetSiswaId tersebut!
    if (siswaNameFromMessage) {
      const resolutionFromName = await resolveSiswaFromMessage(siswaNameFromMessage, userId, userRole);
      if (resolutionFromName.status === 'found') {
        siswaData = resolutionFromName.siswa;
        targetSiswaId = siswaData.id;
      }
    }

    if (!siswaData && targetSiswaId) {
      const access = await verifySiswaAccess(targetSiswaId, userId, userRole);
      if (!access.hasAccess) {
        return res.status(403).json({ error: access.error });
      }
      siswaData = access.siswa;
    } else if (!siswaData) {
      const lookupText = siswaNameFromMessage || trimmedMsg;
      const resolution = await resolveSiswaFromMessage(lookupText, userId, userRole);

      if (resolution.status === 'found') {
        siswaData = resolution.siswa;
        targetSiswaId = siswaData.id;
      } else if (userRole === 'ortu') {
        const ortuSiswa = await OrangTua.findOne({
          where: { id: userId },
          include: [{
            model: Siswa,
            attributes: ['id', 'nama', 'nis'],
            include: [{ model: Kelas, attributes: ['nama'] }]
          }]
        });
        if (ortuSiswa && ortuSiswa.Siswas && ortuSiswa.Siswas.length > 0) {
          siswaData = ortuSiswa.Siswas[0];
          targetSiswaId = siswaData.id;
        } else {
          return res.status(404).json({ error: 'Anda belum memiliki data anak yang tercatat di sistem.' });
        }
      } else {
        // Cek apakah guru/admin bertanya tentang siswa berisiko / rekap kelas secara umum
        const classOverview = await handleGuruClassOverviewQuery(trimmedMsg, userId, userRole);
        if (classOverview) {
          return res.json({
            ...classOverview,
            response_time_ms: Date.now() - reqStartedAt
          });
        }

        if (resolution.status === 'ambiguous' || resolution.status === 'suggestions') {
          const candidateOptions = resolution.candidates.map(s => s.nama);
          const promptText = resolution.status === 'ambiguous'
            ? `Ditemukan beberapa siswa yang cocok dengan **"${resolution.queryText}"**. Silakan pilih siswa yang Anda maksud:`
            : `Siswa dengan nama **"${resolution.queryText}"** tidak ditemukan persis. Apakah maksud Anda salah satu siswa berikut?`;
          return res.json({
            reply: promptText,
            isAcademic: true,
            options: candidateOptions,
            response_time_ms: Date.now() - reqStartedAt
          });
        } else if (resolution.status === 'no_access') {
          const candidateOptions = resolution.candidates.map(s => s.nama);
          return res.json({
            reply: `Siswa dengan nama **"${resolution.queryText}"** berada di kelas lain yang tidak Anda ajar.${candidateOptions.length > 0 ? '\n\nBerikut beberapa siswa di kelas Anda yang dapat diperiksa:' : ''}`,
            isAcademic: true,
            options: candidateOptions,
            response_time_ms: Date.now() - reqStartedAt
          });
        } else if (resolution.status === 'not_found') {
          const candidateOptions = resolution.candidates.map(s => s.nama);
          return res.json({
            reply: `Siswa dengan nama **"${resolution.queryText}"** tidak ditemukan dalam data siswa yang dapat Anda akses.${candidateOptions.length > 0 ? '\n\nBerikut beberapa siswa yang tersedia untuk diperiksa:' : '\n\nBelum ada data siswa yang tersedia di sistem atau kelas Anda.'}`,
            isAcademic: true,
            options: candidateOptions,
            response_time_ms: Date.now() - reqStartedAt
          });
        } else {
          const sampleSiswa = await getAccessibleSiswaList(userId, userRole, 4);
          const exampleName = sampleSiswa.length > 0 ? sampleSiswa[0].nama : 'Nama Siswa';
          const firstWord = exampleName.split(' ')[0];
          return res.json({
            reply: `Silakan sebutkan nama siswa atau pilih siswa yang ingin Anda tanyakan terlebih dahulu (contoh: *"${exampleName}"* atau *"Bagaimana kehadiran ${firstWord}?"*).`,
            isAcademic: true,
            options: [
              ...(userRole === 'guru' ? ['Siapa siswa berisiko di kelas saya?'] : []),
              ...sampleSiswa.map(s => s.nama)
            ],
            response_time_ms: Date.now() - reqStartedAt
          });
        }
      }
    }

    // 4. Cek apakah input hanya mengirimkan nama anak (tanpa pertanyaan spesifik)
    const hasSpecificQuery = isSpecificQuery(trimmedMsg);
    if (!hasSpecificQuery) {
      const kelasNama = getKelasNama(siswaData);
      return res.json({
        reply: `Data ananda **${siswaData.nama}** (NIS: ${siswaData.nis}, Kelas: ${kelasNama}) telah ditemukan! 🎉\n\nSilakan pilih informasi apa yang ingin Anda ketahui seputar ananda:\n1. 📋 **Ringkasan Pembelajaran**: Rangkuman materi pelajaran yang telah dipelajari dan jurnal kelas.\n2. 📊 **Persentase Kehadiran**: Rincian total absensi hadir, sakit, izin, alpa, dan persentase kehadiran.\n3. 🌟 **Ringkasan Keaktifan & Kedisiplinan**: Waktu kedatangan (keterlambatan) serta catatan keaktifan guru di kelas.\n4. 📝 **Informasi Nilai / Akademik**: Rincian capaian nilai tugas, ulangan, dan evaluasi belajar.\n\nSilakan ketik pertanyaan atau klik opsi di bawah ini:`,
        isAcademic: true,
        isStudentMenu: true,
        siswa: {
          id: siswaData.id,
          nama: siswaData.nama,
          nis: siswaData.nis,
          kelas: kelasNama
        },
        options: [
          `Ringkasan pembelajaran ${siswaData.nama}`,
          `Persentase kehadiran ${siswaData.nama}`,
          `Ringkasan keaktifan ${siswaData.nama}`,
          `Lihat nilai ${siswaData.nama}`
        ],
        response_time_ms: Date.now() - reqStartedAt
      });
    }

    // 5. Cek cache respon chatbot untuk pertanyaan & siswa yang sama (TTL 45 detik)
    const responseCacheKey = `resp:${userRole}:${userId}:${targetSiswaId}:${trimmedMsg.toLowerCase()}`;
    const cachedResp = chatbotResponseCache.get(responseCacheKey);
    if (cachedResp) {
      return res.json({
        ...cachedResp,
        cached: true,
        response_time_ms: Date.now() - reqStartedAt
      });
    }

    // Ambil aktivitas mingguan (dengan cache singkat 30 detik per siswa)
    const activityCacheKey = `act:${targetSiswaId}`;
    let activity = siswaActivityCache.get(activityCacheKey);
    if (!activity) {
      activity = await getSiswaWeeklyActivity(targetSiswaId);
      siswaActivityCache.set(activityCacheKey, activity, 30 * 1000);
    }

    const { absensi: weeklyAbsensi, infoNote, nilai: studentNilai } = activity;
    const academicContext = buildAcademicContext(siswaData, weeklyAbsensi, infoNote, studentNilai);

    const fullPrompt = `${ACADEMIC_SYSTEM_PROMPT}

${academicContext}

Pertanyaan pengguna: ${trimmedMsg}`;

    let aiReply = '';
    let source = 'gemini';
    try {
      aiReply = await generateGeminiContent(fullPrompt);
    } catch (aiErr) {
      console.warn('[Chatbot] Gemini gagal/timeout, memakai fallback deterministik:', aiErr.message);
      aiReply = buildDeterministicAcademicReply(siswaData, weeklyAbsensi, studentNilai, trimmedMsg);
      source = 'deterministic-fallback';
    }

    const payload = {
      reply: aiReply,
      isAcademic: true,
      source,
      siswa: {
        id: siswaData.id,
        nama: siswaData.nama,
        nis: siswaData.nis,
        kelas: getKelasNama(siswaData)
      }
    };

    chatbotResponseCache.set(responseCacheKey, payload, 45 * 1000);

    res.json({
      ...payload,
      cached: false,
      response_time_ms: Date.now() - reqStartedAt
    });

  } catch (error) {
    console.error('[Chatbot] Error:', error);
    res.status(500).json({ error: 'Terjadi kesalahan pada server' });
  }
});

module.exports = router;
