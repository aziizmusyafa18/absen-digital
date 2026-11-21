const { Op } = require('sequelize');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const { Siswa, Absensi, Jurnal, Kelas } = require('../models');

/**
 * Inisialisasi model Gemini dengan fallback berjenjang
 */
function getGenerativeModel() {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'dummy_key') {
        throw new Error('GEMINI_API_KEY belum dikonfigurasi di file .env');
    }
    const genAI = new GoogleGenerativeAI(apiKey);
    const preferredModel = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    return { genAI, preferredModel };
}

/**
 * Ambil data absensi dan jurnal siswa selama N minggu terakhir (default: 4 minggu)
 */
async function getStudentAttendanceData(siswaId, weeks = 4) {
    const siswa = await Siswa.findByPk(siswaId, {
        include: [{ model: Kelas, attributes: ['id', 'nama', 'tingkat', 'tahun_ajaran'] }]
    });

    if (!siswa) {
        throw new Error(`Siswa dengan ID ${siswaId} tidak ditemukan.`);
    }

    const endDate = new Date();
    endDate.setHours(23, 59, 59, 999);
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - (weeks * 7));
    startDate.setHours(0, 0, 0, 0);

    const absensiList = await Absensi.findAll({
        where: {
            siswa_id: siswaId
        },
        include: [{
            model: Jurnal,
            where: {
                tanggal: {
                    [Op.between]: [startDate, endDate]
                }
            },
            attributes: ['id', 'tanggal', 'jam_mulai', 'jam_selesai', 'mata_pelajaran', 'status_masuk', 'menit_keterlambatan', 'catatan']
        }],
        order: [[Jurnal, 'tanggal', 'ASC'], [Jurnal, 'jam_mulai', 'ASC']]
    });

    // Hitung statistik komprehensif
    const stats = calculateAttendanceStatistics(absensiList, startDate, endDate, weeks);

    return {
        siswa: {
            id: siswa.id,
            nama: siswa.nama,
            nis: siswa.nis,
            kelas: siswa.Kela ? siswa.Kela.nama : (siswa.Kelas ? siswa.Kelas.nama : '-'),
            no_hp_ortu: siswa.no_hp_ortu,
            nama_ortu: siswa.nama_ortu
        },
        periode: {
            minggu: weeks,
            dari: startDate.toISOString().split('T')[0],
            sampai: endDate.toISOString().split('T')[0]
        },
        stats,
        rawRecords: absensiList.map(a => ({
            id: a.id,
            status: a.status,
            keterangan: a.keterangan,
            tanggal: a.Jurnal ? a.Jurnal.tanggal : null,
            mapel: a.Jurnal ? a.Jurnal.mata_pelajaran : '-',
            jam: a.Jurnal ? `${a.Jurnal.jam_mulai} - ${a.Jurnal.jam_selesai}` : '-',
            status_masuk: a.Jurnal ? a.Jurnal.status_masuk : 'tepat_waktu',
            menit_keterlambatan: a.Jurnal ? a.Jurnal.menit_keterlambatan : 0,
            catatan_guru: a.Jurnal ? a.Jurnal.catatan : ''
        }))
    };
}

/**
 * Kalkulasi statistik analitik: distribusi hari, tren mingguan, streak alpa, dan mapel
 */
function calculateAttendanceStatistics(absensiList, startDate, endDate, weeks) {
    const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

    const perHari = {
        'Senin': { hadir: 0, izin: 0, tanpa_ket: 0, total: 0 },
        'Selasa': { hadir: 0, izin: 0, tanpa_ket: 0, total: 0 },
        'Rabu': { hadir: 0, izin: 0, tanpa_ket: 0, total: 0 },
        'Kamis': { hadir: 0, izin: 0, tanpa_ket: 0, total: 0 },
        'Jumat': { hadir: 0, izin: 0, tanpa_ket: 0, total: 0 },
        'Sabtu': { hadir: 0, izin: 0, tanpa_ket: 0, total: 0 }
    };

    const perMapel = {};
    const weeklyBuckets = [];
    for (let w = 0; w < weeks; w++) {
        weeklyBuckets.push({
            minggu_ke: w + 1,
            label: `Minggu ${w + 1}`,
            hadir: 0,
            izin: 0,
            tanpa_ket: 0,
            total: 0,
            persentase_hadir: 0
        });
    }

    let totalHadir = 0;
    let totalIzin = 0;
    let totalAlpa = 0;
    let currentConsecutiveAlpa = 0;
    let maxConsecutiveAlpa = 0;
    let streakCounter = 0;

    const totalDaysSpan = Math.max(1, (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
    const daysPerBucket = totalDaysSpan / weeks;

    absensiList.forEach((a) => {
        const j = a.Jurnal;
        const status = a.status; // 'hadir', 'izin', 'tanpa_ket'
        if (status === 'hadir') totalHadir++;
        else if (status === 'izin') totalIzin++;
        else if (status === 'tanpa_ket') totalAlpa++;

        // Hitung streak alpa berurutan
        if (status === 'tanpa_ket') {
            streakCounter++;
            if (streakCounter > maxConsecutiveAlpa) maxConsecutiveAlpa = streakCounter;
        } else {
            streakCounter = 0;
        }

        if (j && j.tanggal) {
            const tgl = new Date(j.tanggal);
            const dName = dayNames[tgl.getDay()];
            if (perHari[dName]) {
                perHari[dName].total++;
                if (status === 'hadir') perHari[dName].hadir++;
                else if (status === 'izin') perHari[dName].izin++;
                else if (status === 'tanpa_ket') perHari[dName].tanpa_ket++;
            }

            // Mapel breakdown
            const mapel = j.mata_pelajaran || 'Umum';
            if (!perMapel[mapel]) {
                perMapel[mapel] = { hadir: 0, izin: 0, tanpa_ket: 0, total: 0 };
            }
            perMapel[mapel].total++;
            if (status === 'hadir') perMapel[mapel].hadir++;
            else if (status === 'izin') perMapel[mapel].izin++;
            else if (status === 'tanpa_ket') perMapel[mapel].tanpa_ket++;

            // Weekly breakdown
            const diffDays = Math.max(0, (tgl.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
            let bucketIdx = Math.floor(diffDays / daysPerBucket);
            if (bucketIdx >= weeks) bucketIdx = weeks - 1;
            if (bucketIdx < 0) bucketIdx = 0;

            const wb = weeklyBuckets[bucketIdx];
            wb.total++;
            if (status === 'hadir') wb.hadir++;
            else if (status === 'izin') wb.izin++;
            else if (status === 'tanpa_ket') wb.tanpa_ket++;
        }
    });

    currentConsecutiveAlpa = streakCounter;

    weeklyBuckets.forEach(b => {
        b.persentase_hadir = b.total > 0 ? Math.round((b.hadir / b.total) * 100) : 0;
    });

    const totalSessions = absensiList.length;
    const persentaseHadir = totalSessions > 0 ? Math.round((totalHadir / totalSessions) * 100) : 0;
    const persentaseAlpa = totalSessions > 0 ? Math.round((totalAlpa / totalSessions) * 100) : 0;

    return {
        total_sesi: totalSessions,
        total_hadir: totalHadir,
        total_izin: totalIzin,
        total_alpa: totalAlpa,
        persentase_hadir: persentaseHadir,
        persentase_alpa: persentaseAlpa,
        streak_alpa_terakhir: currentConsecutiveAlpa,
        max_streak_alpa: maxConsecutiveAlpa,
        distribusi_hari: perHari,
        tren_mingguan: weeklyBuckets,
        distribusi_mapel: perMapel
    };
}

/**
 * Rule-based heuristic pattern detector (sebagai pelengkap & cadangan jika AI offline)
 */
function detectHeuristicPatterns(stats) {
    const patterns = [];
    let riskLevel = 'AMAN';
    let riskScore = 15;

    // 1. Pola Sering Absen Hari Senin
    const seninStats = stats.distribusi_hari['Senin'];
    if (seninStats && seninStats.tanpa_ket >= 2) {
        const alpaSeninRatio = stats.total_alpa > 0 ? (seninStats.tanpa_ket / stats.total_alpa) : 0;
        if (alpaSeninRatio >= 0.4 || seninStats.tanpa_ket >= 3) {
            patterns.push({
                kode: 'SENIN_SYNDROME',
                nama: 'Pola Sering Absen Hari Senin (Sindrom Pasca-Libur Pekan)',
                keterangan: `Terdeteksi ${seninStats.tanpa_ket} kali tidak hadir di hari Senin (${Math.round(alpaSeninRatio * 100)}% dari seluruh alpa siswa). Siswa memiliki kecenderungan memperpanjang akhir pekan.`
            });
            riskScore += 25;
        }
    }

    // 2. Pola Penurunan Kehadiran Bertahap (Gradual Decline)
    const trends = stats.tren_mingguan;
    if (trends && trends.length >= 3) {
        let isDeclining = true;
        let declineCount = 0;
        for (let i = 1; i < trends.length; i++) {
            if (trends[i].total > 0 && trends[i - 1].total > 0) {
                if (trends[i].persentase_hadir < trends[i - 1].persentase_hadir) {
                    declineCount++;
                } else if (trends[i].persentase_hadir > trends[i - 1].persentase_hadir + 10) {
                    isDeclining = false;
                }
            }
        }
        if (declineCount >= 2 && trends[trends.length - 1].persentase_hadir < 75) {
            patterns.push({
                kode: 'PENURUNAN_BERTAHAP',
                nama: 'Pola Penurunan Kehadiran Bertahap (Gradual Decline)',
                keterangan: `Kehadiran siswa mengalami penurunan konsisten dari pekan awal (${trends[0].persentase_hadir}%) hingga pekan terakhir (${trends[trends.length - 1].persentase_hadir}%). Mengindikasikan kejenuhan, masalah personal, atau disengagement belajar.`
            });
            riskScore += 30;
        }
    }

    // 3. Rule Alpa Berturut-turut (3x atau lebih)
    if (stats.max_streak_alpa >= 3 || stats.streak_alpa_terakhir >= 3) {
        patterns.push({
            kode: 'ALPA_BERTURUT',
            nama: 'Peringatan Kritis: Alpa Berturut-turut (≥ 3 Kali)',
            keterangan: `Siswa tercatat tidak hadir tanpa keterangan selama ${stats.max_streak_alpa} sesi berurutan. Memerlukan intervensi segera dari pihak sekolah.`
        });
        riskScore += 35;
    }

    // 4. Pola Absen Mapel Tertentu
    for (const [mapel, mStats] of Object.entries(stats.distribusi_mapel)) {
        if (mStats.tanpa_ket >= 2 && mStats.total >= 3) {
            const mapelAlpaRate = Math.round((mStats.tanpa_ket / mStats.total) * 100);
            if (mapelAlpaRate >= 50) {
                patterns.push({
                    kode: 'BOLOS_MAPEL_SPESIFIK',
                    nama: `Pola Menghindari Mata Pelajaran Tertentu (${mapel})`,
                    keterangan: `Siswa memiliki tingkat alpa ${mapelAlpaRate}% pada mapel ${mapel} (${mStats.tanpa_ket} dari ${mStats.total} pertemuan). Kemungkinan ada kesulitan akademik atau ketidakcocokan belajar.`
                });
                riskScore += 20;
            }
        }
    }

    // 5. Ambang Batas Kehadiran Total < 75%
    if (stats.total_sesi >= 5 && stats.persentase_hadir < 75) {
        patterns.push({
            kode: 'KEHADIRAN_DIBAWAH_STANDAR',
            nama: 'Persentase Kehadiran Berada di Bawah Standar Kelulusan (< 75%)',
            keterangan: `Total persentase kehadiran siswa adalah ${stats.persentase_hadir}%, berada di bawah batas minimum kelulusan dan kenaikan kelas (75%).`
        });
        riskScore += 25;
    }

    // Hitung tingkat risiko
    riskScore = Math.min(100, riskScore);
    if (riskScore >= 70 || stats.streak_alpa_terakhir >= 3 || stats.persentase_hadir < 65) {
        riskLevel = 'TINGGI';
    } else if (riskScore >= 45 || patterns.length >= 1 || stats.persentase_hadir < 80) {
        riskLevel = 'SEDANG';
    } else if (riskScore >= 25 || stats.total_alpa > 0) {
        riskLevel = 'RENDAH';
    } else {
        riskLevel = 'AMAN';
    }

    return { patterns, riskLevel, riskScore };
}

/**
 * Panggil Gemini AI untuk menghasilkan wawasan mendalam, ringkasan naratif, dan rekomendasi BK & Wali Kelas
 */
async function analyzeAttendanceWithGemini(studentData) {
    const { siswa, periode, stats } = studentData;
    const heuristic = detectHeuristicPatterns(stats);

    // Siapkan ringkasan teks untuk prompt AI
    const hariSummary = Object.entries(stats.distribusi_hari)
        .map(([h, s]) => `${h}: Hadir ${s.hadir}, Izin ${s.izin}, Alpa ${s.tanpa_ket}`)
        .join('; ');

    const trenSummary = stats.tren_mingguan
        .map(w => `${w.label}: ${w.persentase_hadir}% (Hadir ${w.hadir}, Alpa ${w.tanpa_ket})`)
        .join(' -> ');

    const mapelSummary = Object.entries(stats.distribusi_mapel)
        .map(([m, s]) => `${m}: Hadir ${s.hadir}, Alpa ${s.tanpa_ket}`)
        .join('; ');

    const prompt = `Kamu adalah Pakar Analisis Presensi & Bimbingan Konseling Sekolah (ADINDA).
Tugasmu adalah menganalisis data presensi siswa selama ${periode.minggu} minggu terakhir, mengidentifikasi POLA TERSEMBUNYI ketidakhadiran (seperti sering absen di hari Senin, tren penurunan bertahap, menghindari mapel tertentu, atau absensi beruntun), lalu menghasilkan ringkasan naratif prediktif serta rekomendasi tindakan praktis untuk Guru Bimbingan Konseling (BK) dan Wali Kelas.

PROFIL SISWA:
- Nama: ${siswa.nama}
- NIS: ${siswa.nis || '-'}
- Kelas: ${siswa.kelas}
- Periode Evaluasi: ${periode.dari} s/d ${periode.sampai} (${periode.minggu} minggu terakhir)

DATA STATISTIK ABSENSI:
- Total Sesi/Pertemuan: ${stats.total_sesi} sesi
- Hadir: ${stats.total_hadir} (${stats.persentase_hadir}%)
- Izin: ${stats.total_izin}
- Tanpa Keterangan (Alpa): ${stats.total_alpa} (${stats.persentase_alpa}%)
- Alpa Berurutan Maksimal: ${stats.max_streak_alpa} sesi (Terakhir: ${stats.streak_alpa_terakhir} sesi)
- Distribusi Hari: ${hariSummary}
- Tren Kehadiran Mingguan: ${trenSummary}
- Sebaran Mapel: ${mapelSummary || 'Belum ada rincian mapel'}

PETUNJUK ANALISIS (LANDASAN AKADEMIK):
1. Teliti apakah ada pola hari spesifik (contoh: sering alpa di hari Senin / pasca libur).
2. Teliti apakah ada penurunan kehadiran bertahap (contoh: minggu ke-1 baik, lalu merosot drastis di minggu ke-3 atau ke-4).
3. Teliti apakah ada masalah pada mata pelajaran spesifik atau alpa beruntun (rule 3x alpa berturut-turut).
4. Tentukan TINGKAT RISIKO: "TINGGI", "SEDANG", "RENDAH", atau "AMAN".
5. Buat RINGKASAN NARATIF (2-3 paragraf) yang komprehensif, objektif, dan akademis.
6. Buat REKOMENDASI TINDAKAN KHUSUS GURU BK (langkah asesmen psikologis, pemanggilan konseling, rencana intervensi).
7. Buat REKOMENDASI TINDAKAN KHUSUS WALI KELAS (langkah kelas, dialog awal, pemantauan presensi harian).
8. Buat DRAFT PESAN WHATSAPP ORANG TUA yang santun, profesional, solutif, dan tidak menghakimi.

FORMAT OUTPUT WAJIB BERUPA JSON VALID (tanpa teks di luar JSON) dengan struktur persis seperti ini:
{
  "tingkat_risiko": "TINGGI" | "SEDANG" | "RENDAH" | "AMAN",
  "skor_risiko": 0-100,
  "pola_terdeteksi": [
    "Nama pola yang jelas (misal: Sering Absen di Hari Senin)",
    "Nama pola kedua jika ada"
  ],
  "ringkasan_naratif": "Ringkasan naratif komprehensif 2-3 paragraf...",
  "indikator_kunci": [
    "Poin fakta statistik kunci 1",
    "Poin fakta statistik kunci 2"
  ],
  "rekomendasi_bk": [
    "Langkah tindakan konkret untuk Guru BK 1",
    "Langkah tindakan konkret untuk Guru BK 2"
  ],
  "rekomendasi_wali_kelas": [
    "Langkah tindakan konkret untuk Wali Kelas 1",
    "Langkah tindakan konkret untuk Wali Kelas 2"
  ],
  "draft_pesan_ortu": "Selamat pagi/siang Bapak/Ibu, salam hormat dari pihak sekolah..."
}`;

    let aiResult = null;
    try {
        const { genAI, preferredModel } = getGenerativeModel();
        const modelsToTry = [preferredModel, 'gemini-flash-lite-latest', 'gemini-3.5-flash', 'gemini-1.5-flash'].filter((v, i, a) => a.indexOf(v) === i);

        for (const modelName of modelsToTry) {
            try {
                const model = genAI.getGenerativeModel({ model: modelName });
                const result = await model.generateContent(prompt);
                const rawText = result.response.text().trim();

                // Bersihkan Markdown triple backticks jika ada
                let cleanJson = rawText;
                if (cleanJson.startsWith('```')) {
                    cleanJson = cleanJson.replace(/^```json\s*/i, '').replace(/^```\s*/, '').replace(/```$/, '').trim();
                }

                aiResult = JSON.parse(cleanJson);
                break;
            } catch (err) {
                console.warn(`[AttendancePatternAI] Model ${modelName} gagal: ${err.message}. Mencoba model lain...`);
            }
        }
    } catch (e) {
        console.error('[AttendancePatternAI] Gagal menghubungi Gemini API:', e.message);
    }

    // Jika AI berhasil dan output valid
    if (aiResult && aiResult.tingkat_risiko && Array.isArray(aiResult.pola_terdeteksi)) {
        return {
            source: 'gemini-ai',
            siswa: studentData.siswa,
            periode: studentData.periode,
            stats: studentData.stats,
            analisis: {
                tingkat_risiko: aiResult.tingkat_risiko,
                skor_risiko: typeof aiResult.skor_risiko === 'number' ? aiResult.skor_risiko : heuristic.riskScore,
                pola_terdeteksi: aiResult.pola_terdeteksi,
                ringkasan_naratif: aiResult.ringkasan_naratif,
                indikator_kunci: aiResult.indikator_kunci || [],
                rekomendasi_bk: aiResult.rekomendasi_bk || [],
                rekomendasi_wali_kelas: aiResult.rekomendasi_wali_kelas || [],
                draft_pesan_ortu: aiResult.draft_pesan_ortu
            }
        };
    }

    // FALLBACK: Gunakan analisis heuristik berbasis aturan cerdas
    return generateHeuristicAnalysisResponse(studentData, heuristic);
}

/**
 * Buat respons analisis berbasis aturan heuristik cerdas (Fallback saat Gemini offline)
 */
function generateHeuristicAnalysisResponse(studentData, heuristic) {
    const { siswa, periode, stats } = studentData;
    const polaNames = heuristic.patterns.map(p => p.nama);
    if (polaNames.length === 0) {
        polaNames.push('Pola Presensi Normal & Stabil');
    }

    const narasiPola = heuristic.patterns.map(p => p.keterangan).join(' ');

    const ringkasanNaratif = `Berdasarkan rekapitulasi data presensi ananda ${siswa.nama} pada periode ${periode.dari} hingga ${periode.sampai} (${periode.minggu} minggu terakhir), tercatat total ${stats.total_sesi} sesi pertemuan dengan ${stats.total_hadir} kali hadir (${stats.persentase_hadir}%), ${stats.total_izin} kali izin, dan ${stats.total_alpa} kali alpa (${stats.persentase_alpa}%). ${narasiPola || 'Tidak ditemukan anomali atau pola ketidakhadiran berulang yang signifikan. Presensi siswa dalam batas wajar.'} Dengan indikator tersebut, tingkat risiko siswa diklasifikasikan pada kategori ${heuristic.riskLevel}.`;

    const rekomendasiBK = [];
    const rekomendasiWali = [];

    if (heuristic.riskLevel === 'TINGGI') {
        rekomendasiBK.push('Lakukan pemanggilan konseling individual segera untuk mendalami kendala psikologis, keluarga, atau lingkungan.');
        rekomendasiBK.push('Jadwalkan konferensi kasus bersama wali kelas dan rencanakan kunjungan rumah (home visit) apabila siswa tidak hadir kembali.');
        rekomendasiWali.push('Hubungi orang tua secara langsung via telepon/WhatsApp untuk konfirmasi alasan ketidakhadiran berulang.');
        rekomendasiWali.push('Lakukan pemantauan harian ketat di awal jam pertama setiap hari masuk sekolah.');
    } else if (heuristic.riskLevel === 'SEDANG') {
        rekomendasiBK.push('Lakukan sesi konseling suportif untuk memetakan motivasi belajar dan memberikan bimbingan kedisiplinan.');
        rekomendasiBK.push('Koordinasikan asesmen gaya belajar atau dinamika pertemanan kelas dengan wali kelas.');
        rekomendasiWali.push('Lakukan pendekatan personal santai kepada siswa untuk menanyakan kendala yang sedang dihadapi.');
        rekomendasiWali.push('Berikan informasi berkala kepada orang tua mengenai riwayat ketidakhadiran ananda.');
    } else {
        rekomendasiBK.push('Pertahankan pemantauan berkala melalui sistem presensi digital.');
        rekomendasiWali.push('Berikan apresiasi atas kedisiplinan dan konsistensi kehadiran siswa di kelas.');
    }

    const draftPesanOrtu = `Selamat pagi/siang Bapak/Ibu orang tua/wali dari ananda *${siswa.nama}*. Kami dari pihak sekolah ingin menyampaikan perkembangan presensi ananda selama ${periode.minggu} pekan terakhir dengan tingkat kehadiran ${stats.persentase_hadir}%. ${heuristic.patterns.length > 0 ? `Sistem kami mendeteksi adanya catatan ketidakhadiran (${polaNames.join(', ')}). ` : ''}Kami memohon kerja sama Bapak/Ibu untuk mendampingi ananda dan memastikan kehadirannya di sekolah secara optimal demi kelancaran proses belajar. Terima kasih atas perhatian dan kerja samanya.`;

    return {
        source: 'heuristic-engine',
        siswa,
        periode,
        stats,
        analisis: {
            tingkat_risiko: heuristic.riskLevel,
            skor_risiko: heuristic.riskScore,
            pola_terdeteksi: polaNames,
            ringkasan_naratif: ringkasanNaratif,
            indikator_kunci: [
                `Kehadiran: ${stats.persentase_hadir}% (${stats.total_hadir}/${stats.total_sesi} sesi)`,
                `Total Alpa: ${stats.total_alpa} sesi`,
                `Streak Alpa Maksimal: ${stats.max_streak_alpa} sesi`,
                ...heuristic.patterns.map(p => p.nama)
            ],
            rekomendasi_bk: rekomendasiBK,
            rekomendasi_wali_kelas: rekomendasiWali,
            draft_pesan_ortu: draftPesanOrtu
        }
    };
}

/**
 * Analisis seluruh siswa dalam satu kelas untuk mendeteksi siswa berisiko secara kolektif
 */
async function analyzeClassAttendancePatterns(kelasId, weeks = 4) {
    const kelas = await Kelas.findByPk(kelasId, {
        include: [{
            model: Siswa,
            attributes: ['id', 'nama', 'nis', 'no_hp_ortu', 'status']
        }]
    });

    if (!kelas) {
        throw new Error(`Kelas dengan ID ${kelasId} tidak ditemukan.`);
    }

    const siswaList = (kelas.Siswas || []).filter(s => s.status !== 'nonaktif');
    const hasilAnalisisSiswa = [];

    let totalTinggi = 0;
    let totalSedang = 0;
    let totalRendah = 0;
    let totalAman = 0;

    for (const s of siswaList) {
        try {
            const dataSiswa = await getStudentAttendanceData(s.id, weeks);
            // Untuk pemindaian cepat kelas, gunakan evaluasi pola (gabungan heuristik + AI untuk yang berisiko)
            const heuristic = detectHeuristicPatterns(dataSiswa.stats);

            let detailAnalisis;
            // Jika ada indikasi risiko (SEDANG / TINGGI), lakukan analisis mendalam via Gemini
            if (heuristic.riskLevel === 'TINGGI' || heuristic.riskLevel === 'SEDANG') {
                detailAnalisis = await analyzeAttendanceWithGemini(dataSiswa);
            } else {
                detailAnalisis = generateHeuristicAnalysisResponse(dataSiswa, heuristic);
            }

            const risiko = detailAnalisis.analisis.tingkat_risiko;
            if (risiko === 'TINGGI') totalTinggi++;
            else if (risiko === 'SEDANG') totalSedang++;
            else if (risiko === 'RENDAH') totalRendah++;
            else totalAman++;

            hasilAnalisisSiswa.push({
                siswa_id: s.id,
                nama: s.nama,
                nis: s.nis,
                no_hp_ortu: s.no_hp_ortu,
                persentase_hadir: dataSiswa.stats.persentase_hadir,
                total_alpa: dataSiswa.stats.total_alpa,
                total_izin: dataSiswa.stats.total_izin,
                streak_alpa: dataSiswa.stats.max_streak_alpa,
                tingkat_risiko: risiko,
                skor_risiko: detailAnalisis.analisis.skor_risiko,
                pola_terdeteksi: detailAnalisis.analisis.pola_terdeteksi,
                ringkasan_naratif: detailAnalisis.analisis.ringkasan_naratif,
                rekomendasi_bk: detailAnalisis.analisis.rekomendasi_bk,
                rekomendasi_wali_kelas: detailAnalisis.analisis.rekomendasi_wali_kelas,
                draft_pesan_ortu: detailAnalisis.analisis.draft_pesan_ortu
            });
        } catch (err) {
            console.error(`Gagal analisis siswa ID ${s.id}:`, err.message);
        }
    }

    // Urutkan siswa berdasarkan risiko tertinggi dahulu
    const riskPriority = { 'TINGGI': 3, 'SEDANG': 2, 'RENDAH': 1, 'AMAN': 0 };
    hasilAnalisisSiswa.sort((a, b) => {
        const diff = (riskPriority[b.tingkat_risiko] || 0) - (riskPriority[a.tingkat_risiko] || 0);
        if (diff !== 0) return diff;
        return (b.skor_risiko || 0) - (a.skor_risiko || 0);
    });

    return {
        kelas: {
            id: kelas.id,
            nama: kelas.nama,
            tingkat: kelas.tingkat,
            tahun_ajaran: kelas.tahun_ajaran
        },
        periode_minggu: weeks,
        ringkasan: {
            total_siswa: siswaList.length,
            total_berisiko_tinggi: totalTinggi,
            total_berisiko_sedang: totalSedang,
            total_berisiko_rendah: totalRendah,
            total_aman: totalAman,
            persentase_berisiko: siswaList.length > 0 ? Math.round(((totalTinggi + totalSedang) / siswaList.length) * 100) : 0
        },
        siswa: hasilAnalisisSiswa
    };
}

module.exports = {
    getStudentAttendanceData,
    calculateAttendanceStatistics,
    detectHeuristicPatterns,
    analyzeAttendanceWithGemini,
    analyzeClassAttendancePatterns
};
