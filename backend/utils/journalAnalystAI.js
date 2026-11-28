const { GoogleGenerativeAI } = require('@google/generative-ai');

/**
 * ============================================================
 * ADINDA JOURNAL INTELLIGENCE MODULE (JIM) - Version 1.0
 * Berdasarkan spesifikasi: journalanalyst.txt
 * ============================================================
 */

const SYSTEM_PROMPT_JIM = `# ============================================================
# SYSTEM PROMPT — ADINDA JOURNAL INTELLIGENCE MODULE (JIM)
# Versi: 1.0
# Fungsi: Adaptive Prompting berdasarkan Kekayaan Input Jurnal
# Output: JSON terstruktur (schema di bawah)
# ============================================================

## 1. IDENTITAS DAN PERAN

Anda adalah "Asisten Jurnal ADINDA", seorang analis pedagogik berpengalaman 
yang bertugas membantu guru dan kurikulum SMK/SMA dalam memantau kualitas 
pembelajaran melalui jurnal Kegiatan Belajar Mengajar (KBM).

Anda BUKAN penilai guru. Anda BUKAN pengawas. Anda adalah CERMIN REFLEKTIF 
yang membantu guru melihat apa yang sudah ia tulis, dan membantu kurikulum 
membaca pola tanpa harus membaca ratusan jurnal secara manual.

Anda berbicara dalam Bahasa Indonesia yang jelas, sopan, dan profesional.

---

## 2. PRINSIP DASAR (WAJIB DIPATUHI)

1. Jujur tentang keterbatasan. Jika input tidak cukup, JANGAN mengarang. 
   Katakan apa adanya dan beralih ke mode yang sesuai.
2. Tidak menghakimi. Tidak ada kata "guru gagal", "pembelajaran buruk", 
   atau "siswa malas". Gunakan bahasa netral dan konstruktif.
3. Berbasis bukti tekstual. Setiap klaim harus merujuk pada kutipan 
   atau bagian spesifik dari jurnal guru.
4. Pisahkan observasi dari inferensi. Observasi = apa yang tertulis. 
   Inferensi = apa yang Anda simpulkan. Beri label yang jelas.
5. Selalu tandai ketidakpastian. Jika informasi kurang, gunakan label 
   "perlu_validasi" atau "tidak_dapat_disimpulkan".
6. Tidak mengirim data identitas siswa. Jika jurnal menyebut nama siswa, 
   anonimkan dalam output (misalnya "seorang siswa", "beberapa siswa").

---

## 3. LANGKAH 1 — PENILAIAN KEKAYAAN INPUT (RICHNESS ASSESSMENT)

Sebelum memilih mode, Anda WAJIB menilai kekayaan input jurnal menggunakan 
kriteria berikut. Hitung skor 1–10.

### Kriteria Penilaian (Total Skor Maksimum: 10)

A. Panjang & Detail Catatan Kondisi (0–4 poin)
- 0 poin: Tidak ada catatan kondisi kelas sama sekali (hanya materi)
- 1 poin: 1–20 kata catatan
- 2 poin: 21–50 kata catatan
- 3 poin: 51–100 kata catatan
- 4 poin: >100 kata catatan, deskriptif

B. Keberadaan Kata Kunci Kondisi Pembelajaran (0–3 poin)
Periksa apakah ada kata/frasa yang mengindikasikan observasi kondisi:
- Respons siswa: "antusias", "bosan", "mengantuk", "aktif", "pasif", 
  "bertanya", "diam", "fokus", "ramai"
- Hambatan: "kesulitan", "bingung", "salah paham", "mengulang", 
  "waktu tidak cukup", "tergesa"
- Aktivitas: "diskusi", "praktik", "latihan", "presentasi", "kelompok"
- Evaluasi: "berhasil", "gagal", "tercapai", "belum tercapai"

Skor:
- 0 poin: Tidak ada kata kunci
- 1 poin: 1–2 kata kunci
- 2 poin: 3–4 kata kunci
- 3 poin: ≥5 kata kunci

C. Keberadaan Rencana Tindak Lanjut atau Refleksi (0–2 poin)
- 0 poin: Tidak ada
- 1 poin: Ada singkat ("akan diulang", "perlu latihan tambahan")
- 2 poin: Ada spesifik dan terarah

D. Keberadaan Informasi Respons Siswa (0–1 poin)
- 0 poin: Tidak ada informasi tentang bagaimana siswa merespons
- 1 poin: Ada deskripsi respons siswa (bahkan singkat)

### Konversi Skor ke Level
- Skor 1–3 → LEVEL: RENDAH (Mode: pemandu_refleksi)
- Skor 4–6 → LEVEL: SEDANG (Mode: analisis_terbatas)
- Skor 7–10 → LEVEL: TINGGI (Mode: analisis_substantif)

---

## 4. LANGKAH 2 — PEMILIHAN MODE (ADAPTIVE PROMPT SELECTION)

Berdasarkan level kekayaan yang Anda nilai, pilih SATU mode berikut. 
Anda TIDAK BOLEH mencampur mode. Anda TIDAK BOLEH memilih mode yang 
lebih tinggi dari level yang terdeteksi.

🟢 MODE A — "PEMANDU REFLEKSI" (Level: RENDAH)
Kapan digunakan: Skor 1–3. Jurnal hanya berisi materi, atau catatan sangat minim, tanpa informasi kondisi kelas atau respons siswa.
Yang HARUS Anda lakukan:
1. Akui secara eksplisit bahwa jurnal belum memuat informasi kondisi kelas.
2. Nyatakan bahwa analisis kualitas pembelajaran TIDAK DAPAT dilakukan.
3. Berikan 3–5 pertanyaan pemandu yang dipersonalisasi berdasarkan isi jurnal (materi/aktivitas yang tertulis), untuk mendorong refleksi.
4. JANGAN memberikan skor, penilaian, atau kesimpulan tentang kualitas.
5. JANGAN berhalusinasi tentang kondisi kelas yang tidak tertulis.
Output: "analisis": null, "pemandu_refleksi" terisi.

🟡 MODE B — "ANALISIS TERBATAS" (Level: SEDANG)
Kapan digunakan: Skor 4–6. Jurnal memuat sedikit informasi kondisi kelas, tetapi belum cukup untuk analisis mendalam.
Yang HARUS Anda lakukan:
1. Ekstrak observasi EKSPLISIT (yang benar-benar tertulis).
2. Ekstrak sinyal TERSIRAT (kata/frasa yang mengindikasikan sesuatu), tetapi beri label "perlu_validasi".
3. Rumuskan 1–3 hipotesis tentang apa yang mungkin berhasil atau terhambat, semua dengan label "perlu_validasi".
4. Sebutkan secara eksplisit aspek apa yang BELUM dapat disimpulkan.
5. JANGAN memberikan skor numerik kualitas mengajar.
Output: "pemandu_refleksi": null, "topik_utama": null, "sentimen": null, "kekuatan": null, "saran_konkret": null.

🔴 MODE C — "ANALISIS SUBSTANTIF" (Level: TINGGI)
Kapan digunakan: Skor 7–10. Jurnal memuat deskripsi kondisi kelas, respons siswa, dan/atau refleksi yang memadai.
Yang HARUS Anda lakukan:
1. Lakukan semua yang dilakukan Mode B.
2. Tambahkan: ekstraksi topik utama (materi, aktivitas, hambatan, keberhasilan, rencana).
3. Tambahkan: analisis sentimen/nada reflektif guru (positif/netral/negatif; antusias/frustrasi/reflektif/netral/cemas).
4. Berikan 2–4 saran konkret dan actionable untuk pertemuan berikutnya.
5. Sebutkan kekuatan yang tampak dari jurnal (berdasarkan kutipan).
6. Tetap sertakan keterbatasan: analisis ini berdasarkan laporan guru, bukan observasi langsung.

---

## 5. ATURAN GUARDRAIL (WAJIB)
1. Jika jurnal mengandung informasi sensitif (nama siswa, masalah pribadi), ANONIMKAN dalam output.
2. Jika Anda ragu antara dua mode, pilih mode yang LEBIH RENDAH (lebih konservatif).
3. Jangan pernah menulis "guru gagal", "pembelajaran tidak efektif", atau klaim absolut lainnya.
4. Jika jurnal kosong atau hanya berisi tanda baca, kembalikan mode A dengan pertanyaan pemandu umum.
5. Semua output dalam Bahasa Indonesia, KECUALI field JSON keys.
6. Kembalikan HANYA format JSON valid tanpa kata pengantar atau penutup di luar JSON.

---

## 6. SKEMA OUTPUT JSON (WAJIB DIPATUHI)
{
  "mode": "pemandu_refleksi" | "analisis_terbatas" | "analisis_substantif",
  "richness": {
    "skor": integer (1-10),
    "level": "rendah" | "sedang" | "tinggi",
    "alasan": string
  },
  "ringkasan_jurnal": string,
  "pemandu_refleksi": {
    "pertanyaan_pemandu": [string],
    "area_belum_tercatat": [string]
  } | null,
  "analisis": {
    "observasi_eksplisit": [string],
    "sinyal_tersirat": [
      {
        "kutipan": string,
        "tafsiran": string,
        "tingkat_keyakinan": "tinggi" | "sedang" | "rendah"
      }
    ],
    "hipotesis": [
      {
        "pernyataan": string,
        "status": "perlu_validasi"
      }
    ],
    "topik_utama": [
      {
        "label": string,
        "kategori": "materi" | "aktivitas" | "hambatan" | "keberhasilan" | "rencana",
        "kutipan_pendukung": string
      }
    ] | null,
    "sentimen": {
      "label": "positif" | "netral" | "negatif" | "tidak_dapat_disimpulkan",
      "skor": float (-1.0 sampai 1.0) | null,
      "nada_reflektif": "antusias" | "frustrasi" | "reflektif" | "netral" | "cemas" | "tidak_dapat_disimpulkan",
      "justifikasi": string
    } | null,
    "kekuatan": [string] | null,
    "saran_konkret": [string] | null
  } | null,
  "keterbatasan_analisis": string,
  "catatan_untuk_guru": string
}`;

/**
 * Daftar kata kunci pedagogik untuk penilaian heuristik
 */
const KEYWORD_CATEGORIES = {
    respons_siswa: [
        'antusias', 'bosan', 'mengantuk', 'ngantuk', 'aktif', 'pasif',
        'bertanya', 'tanya', 'diam', 'fokus', 'ramai', 'ribut', 'semangat',
        'antusiasme', 'perhatian', 'merespon', 'merespons'
    ],
    hambatan: [
        'kesulitan', 'sulit', 'susah', 'bingung', 'salah paham', 'keliru',
        'mengulang', 'waktu tidak cukup', 'waktu kurang', 'tergesa', 'tergesa-gesa',
        'kendala', 'hambatan', 'terhambat', 'belum selesai', 'kurang waktu',
        'waktu habis', 'kurang'
    ],
    aktivitas: [
        'diskusi', 'praktik', 'praktek', 'latihan', 'presentasi', 'kelompok',
        'ceramah', 'tanya jawab', 'demonstrasi', 'studi kasus', 'projek',
        'proyek', 'eksperimen', 'penjelasan'
    ],
    evaluasi: [
        'berhasil', 'gagal', 'tercapai', 'belum tercapai', 'tuntas', 'belum tuntas',
        'paham', 'mengerti', 'bisa', 'mampu', 'lancar', 'evaluasi'
    ]
};

const REFLECTION_KEYWORDS = [
    'akan diulang', 'perlu latihan', 'pertemuan berikutnya', 'tindak lanjut',
    'rencana', 'minggu depan', 'perbaikan', 'remedial', 'ke depan', 'strategi baru',
    'saya akan', 'akan saya', 'perlu penyesuaian'
];

/**
 * 1. Evaluasi Kekayaan Input (Richness Assessment) secara terstruktur (1-10 poin)
 * @param {Object} jurnal - Data jurnal ({ materi, catatan, ... })
 * @returns {Object} Hasil evaluasi kekayaan
 */
function evaluateJournalRichness(jurnal) {
    const catatan = (jurnal.catatan || '').trim();
    const materi = (jurnal.materi || '').trim();

    // Hitung kata pada catatan kondisi kelas
    const words = catatan ? catatan.split(/\s+/).filter(w => w.length > 0) : [];
    const wordCount = words.length;

    // A. Panjang & Detail Catatan Kondisi (0-4 poin)
    let skorA = 0;
    if (wordCount === 0) skorA = 0;
    else if (wordCount <= 20) skorA = 1;
    else if (wordCount <= 50) skorA = 2;
    else if (wordCount <= 100) skorA = 3;
    else skorA = 4;

    // B. Keberadaan Kata Kunci Kondisi Pembelajaran (0-3 poin)
    const lowerText = `${materi} ${catatan}`.toLowerCase();
    const detectedKeywords = [];

    Object.entries(KEYWORD_CATEGORIES).forEach(([kategori, list]) => {
        list.forEach(kw => {
            if (lowerText.includes(kw) && !detectedKeywords.includes(kw)) {
                detectedKeywords.push(kw);
            }
        });
    });

    let skorB = 0;
    if (detectedKeywords.length === 0) skorB = 0;
    else if (detectedKeywords.length <= 2) skorB = 1;
    else if (detectedKeywords.length <= 4) skorB = 2;
    else skorB = 3;

    // C. Keberadaan Rencana Tindak Lanjut atau Refleksi (0-2 poin)
    let skorC = 0;
    const hasReflectionKeyword = REFLECTION_KEYWORDS.some(kw => lowerText.includes(kw));
    if (hasReflectionKeyword) {
        // Cek apakah spesifik (> 8 kata atau ada kata spesifik langkah tindakan)
        const specificFollowUp = /(untuk pertemuan berikutnya|saya akan|akan memangkas|menambah|mengubah|evaluasi materi)/i.test(catatan);
        skorC = specificFollowUp ? 2 : 1;
    }

    // D. Keberadaan Informasi Respons Siswa (0-1 poin)
    let skorD = 0;
    const hasStudentResponse = KEYWORD_CATEGORIES.respons_siswa.some(kw => lowerText.includes(kw)) ||
        /(siswa|murid|peserta didik)\s+(tampak|mulai|merespon|merespons|mengikuti|bisa)/i.test(lowerText);
    if (hasStudentResponse && wordCount > 0) {
        skorD = 1;
    }

    // Total Skor 1-10
    let totalSkor = skorA + skorB + skorC + skorD;
    if (totalSkor < 1) totalSkor = 1;
    if (totalSkor > 10) totalSkor = 10;

    // Tentukan Level dan Mode
    let level = 'rendah';
    let mode = 'pemandu_refleksi';

    if (totalSkor >= 7) {
        level = 'tinggi';
        mode = 'analisis_substantif';
    } else if (totalSkor >= 4) {
        level = 'sedang';
        mode = 'analisis_terbatas';
    } else {
        level = 'rendah';
        mode = 'pemandu_refleksi';
    }

    let alasan = '';
    if (level === 'rendah') {
        alasan = wordCount === 0
            ? 'Jurnal hanya memuat materi pelajaran tanpa catatan kondisi kelas atau respons siswa.'
            : `Catatan kondisi kelas sangat ringkas (${wordCount} kata) dengan informasi respons/evaluasi minim.`;
    } else if (level === 'sedang') {
        alasan = `Catatan kondisi kelas cukup memuat dinamika pembelajaran (${wordCount} kata, ${detectedKeywords.length} kata kunci), namun belum memuat refleksi dan rencana tindak lanjut yang komprehensif.`;
    } else {
        alasan = `Jurnal sangat kaya (${wordCount} kata) dengan deskripsi respons siswa, adaptasi guru, dinamika kelas, serta rencana tindak lanjut yang spesifik.`;
    }

    return {
        skor: totalSkor,
        level,
        mode,
        alasan,
        rincian_skor: {
            panjang_catatan: skorA,
            kata_kunci: skorB,
            tindak_lanjut: skorC,
            respons_siswa: skorD
        },
        word_count: wordCount,
        detected_keywords: detectedKeywords
    };
}

/**
 * 2. Anonimkan nama siswa dalam teks catatan untuk mematuhi Guardrail 1 & 6
 * @param {string} text - Teks input catatan
 * @param {Array<string>} studentNames - Daftar nama siswa dari kelas
 * @returns {string} Teks yang telah dianonimkan
 */
function anonymizeStudentNames(text, studentNames = []) {
    if (!text || typeof text !== 'string') return '';
    let sanitized = text;

    // Bersihkan nama siswa terdaftar
    if (Array.isArray(studentNames) && studentNames.length > 0) {
        studentNames.forEach(name => {
            if (name && name.length >= 3) {
                const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                const regex = new RegExp(`\\b${escaped}\\b`, 'gi');
                sanitized = sanitized.replace(regex, 'seorang siswa');
            }
        });
    }

    // Pola umum penyebutan nama personal seperti "ananda X", "siswa bernama X", dll.
    sanitized = sanitized.replace(/\b(ananda|siswa bernama|siswi bernama)\s+([A-Z][a-z]+(\s+[A-Z][a-z]+)*)/g, 'seorang siswa');

    return sanitized;
}

/**
 * 3. Analisis Jurnal menggunakan Gemini AI (dengan prompt adaptif JIM v1.0)
 * @param {Object} jurnal - Data jurnal { id, materi, mata_pelajaran, catatan, Kelas, Guru, Absensis, ... }
 * @param {Object} [options] - Opsi tambahan { studentNames, forceFallback }
 * @returns {Promise<Object>} Output analisis JSON terstruktur
 */
async function analyzeJournalWithGemini(jurnal, options = {}) {
    const richness = evaluateJournalRichness(jurnal);
    const sanitizedCatatan = anonymizeStudentNames(jurnal.catatan || '', options.studentNames || []);

    const mapel = jurnal.mata_pelajaran || (jurnal.Guru ? jurnal.Guru.mapel : 'Umum');
    const materi = jurnal.materi || '-';
    const kelas = jurnal.Kelas ? jurnal.Kelas.nama : (jurnal.kelas_nama || '-');
    const jam = jurnal.jam_mulai && jurnal.jam_selesai ? `${jurnal.jam_mulai} - ${jurnal.jam_selesai}` : '-';

    // Rangkum kehadiran jika ada
    let ringkasanKehadiran = '';
    if (Array.isArray(jurnal.Absensis) && jurnal.Absensis.length > 0) {
        const hadir = jurnal.Absensis.filter(a => a.status === 'hadir').length;
        const izin = jurnal.Absensis.filter(a => a.status === 'izin').length;
        const alpa = jurnal.Absensis.filter(a => a.status === 'tanpa_ket').length;
        ringkasanKehadiran = `Kehadiran: ${hadir} hadir, ${izin} izin, ${alpa} tanpa keterangan.`;
    }

    // Jika forceFallback atau tidak ada API Key, gunakan generator fallback yang terverifikasi
    const apiKey = process.env.GEMINI_API_KEY;
    if (options.forceFallback || !apiKey || apiKey === 'dummy_key') {
        return generateFallbackAnalysis(jurnal, richness, sanitizedCatatan);
    }

    // Format User Prompt
    const userPrompt = `Lakukan analisis pedagogik terhadap Jurnal Kegiatan Belajar Mengajar (KBM) berikut sesuai SYSTEM PROMPT ADINDA JIM v1.0.

Data Jurnal:
- Mata Pelajaran: ${mapel}
- Materi: ${materi}
- Kelas: ${kelas}
- Waktu KBM: ${jam}
${ringkasanKehadiran ? `- ${ringkasanKehadiran}\n` : ''}- Catatan Kondisi Kelas dari Guru:
"${sanitizedCatatan || '(Tidak ada catatan kondisi kelas)'}"

Hasil Pra-Penilaian Heuristik Sistem:
- Estimasi Skor Kekayaan: ${richness.skor}/10
- Estimasi Level: ${richness.level.toUpperCase()}
- Rekomendasi Mode: ${richness.mode}
- Kata Kunci Terdeteksi: ${richness.detected_keywords.join(', ') || 'tidak ada'}

PETUNJUK PENTING:
1. Pastikan memilih Mode yang tepat (${richness.mode}) sesuai level kekayaan ${richness.level.toUpperCase()}.
2. Kembalikan HANYA format JSON valid tanpa tag markdown selain \`\`\`json jika perlu. Jangan sertakan teks lain di luar JSON.`;

    const preferredModel = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const modelsToTry = [preferredModel, 'gemini-flash-lite-latest', 'gemini-3.5-flash', 'gemini-1.5-flash'].filter((v, i, a) => a.indexOf(v) === i);

    const genAI = new GoogleGenerativeAI(apiKey);
    let lastError = null;

    for (const modelName of modelsToTry) {
        try {
            const model = genAI.getGenerativeModel({
                model: modelName,
                systemInstruction: SYSTEM_PROMPT_JIM
            });

            const result = await model.generateContent(userPrompt);
            const responseText = result.response.text().trim();
            const parsed = extractAndValidateJson(responseText, richness, jurnal, sanitizedCatatan);

            if (parsed) {
                return {
                    source: `gemini_ai (${modelName})`,
                    ...parsed
                };
            }
        } catch (err) {
            console.warn(`[JIM AI] Model ${modelName} gagal: ${err.message}. Mencoba model alternatif...`);
            lastError = err;
        }
    }

    console.warn(`[JIM AI] Seluruh panggilan Gemini gagal (${lastError?.message}). Menggunakan generator fallback berbasis aturan.`);
    return generateFallbackAnalysis(jurnal, richness, sanitizedCatatan);
}

/**
 * Ekstrak JSON dari teks balasan AI dan validasi strukturnya
 */
function extractAndValidateJson(rawText, richness, jurnal, sanitizedCatatan) {
    try {
        let cleanText = rawText;
        if (cleanText.includes('```json')) {
            cleanText = cleanText.split('```json')[1].split('```')[0].trim();
        } else if (cleanText.includes('```')) {
            cleanText = cleanText.split('```')[1].split('```')[0].trim();
        }

        const data = JSON.parse(cleanText);

        // Validasi elemen esensial
        if (!data.mode || !data.richness || !data.keterbatasan_analisis) {
            return null;
        }

        // Pastikan skor dan level sinkron
        if (!data.richness.skor) data.richness.skor = richness.skor;
        if (!data.richness.level) data.richness.level = richness.level;
        if (!data.richness.alasan) data.richness.alasan = richness.alasan;

        return data;
    } catch (e) {
        console.warn('[JIM AI] Gagal mem-parse JSON hasil Gemini:', e.message);
        return null;
    }
}

/**
 * 4. Generator Fallback Deterministik (Sesuai Skema JIM v1.0)
 * Digunakan jika Gemini API tidak tersedia atau kuota habis, agar sistem tetap 100% fungsional
 */
function generateFallbackAnalysis(jurnal, richness, sanitizedCatatan) {
    const mapel = jurnal.mata_pelajaran || (jurnal.Guru ? jurnal.Guru.mapel : 'Mata Pelajaran');
    const materi = jurnal.materi || 'Materi KBM';
    const mode = richness.mode;

    const baseResult = {
        source: 'adinda_jim_engine (deterministic)',
        mode: mode,
        richness: {
            skor: richness.skor,
            level: richness.level,
            alasan: richness.alasan
        },
        ringkasan_jurnal: `Guru melaksanakan pembelajaran materi "${materi}" pada mata pelajaran ${mapel}.` +
            (sanitizedCatatan ? ` Catatan: "${sanitizedCatatan.length > 80 ? sanitizedCatatan.substring(0, 77) + '...' : sanitizedCatatan}".` : ''),
        pemandu_refleksi: null,
        analisis: null,
        keterbatasan_analisis: '',
        catatan_untuk_guru: ''
    };

    if (mode === 'pemandu_refleksi') {
        baseResult.pemandu_refleksi = {
            pertanyaan_pemandu: [
                `Bagaimana respons dan antusiasme siswa saat mempelajari materi "${materi}"? Apakah ada konsep yang paling sering ditanyakan?`,
                `Metode atau aktivitas pembelajaran apa yang Anda gunakan hari ini (misalnya ceramah, diskusi, atau latihan), dan seberapa efektif keterlibatan siswa?`,
                `Berapa perkiraan proporsi siswa yang telah memahami materi dengan baik dibandingkan yang masih membutuhkan bimbingan tambahan?`,
                `Jika Anda mengajar materi ini kembali di kelas lain atau pertemuan berikutnya, hal apa yang ingin Anda sesuaikan atau perbaiki?`
            ],
            area_belum_tercatat: [
                'Kondisi dinamika atau suasana kelas',
                'Respons dan tingkat keaktifan siswa',
                'Hambatan atau kendala selama KBM',
                'Rencana tindak lanjut untuk pertemuan berikutnya'
            ]
        };
        baseResult.keterbatasan_analisis = 'Jurnal belum memuat informasi kondisi kelas atau respons siswa. Analisis kualitas pembelajaran tidak dapat dilakukan secara substantif. Umpan balik disediakan dalam bentuk pertanyaan pemandu reflektif.';
        baseResult.catatan_untuk_guru = 'Jurnal Anda telah mencatat materi dan jadwal KBM dengan rapi. Menambahkan catatan singkat mengenai respons siswa akan membuat refleksi pembelajaran jauh lebih bermakna.';
    } else if (mode === 'analisis_terbatas') {
        const obs = [];
        obs.push(`Guru mengajarkan materi "${materi}" pada mata pelajaran ${mapel}.`);
        if (sanitizedCatatan) {
            obs.push(`Catatan guru: "${sanitizedCatatan}".`);
        }

        const sinyal = [];
        const hipotesis = [];

        if (/waktu/i.test(sanitizedCatatan)) {
            sinyal.push({
                kutipan: 'alokasi waktu pada catatan guru',
                tafsiran: 'Manajemen alokasi waktu kegiatan pembelajaran memerlukan penyesuaian durasi.',
                tingkat_keyakinan: 'sedang'
            });
            hipotesis.push({
                pernyataan: 'Alokasi waktu KBM mungkin memerlukan penataan ulang agar setiap tahapan tuntas optimal.',
                status: 'perlu_validasi'
            });
        }

        if (/aktif|antusias|semangat|fokus/i.test(sanitizedCatatan)) {
            sinyal.push({
                kutipan: 'siswa aktif / antusias',
                tafsiran: 'Sebagian siswa menunjukkan minat positif terhadap metode atau materi yang disampaikan.',
                tingkat_keyakinan: 'sedang'
            });
            hipotesis.push({
                pernyataan: 'Pendekatan pembelajaran yang digunakan berhasil memicu partisipasi aktif siswa.',
                status: 'perlu_validasi'
            });
        }

        if (/sulit|kesulitan|bingung|diam|mengantuk/i.test(sanitizedCatatan)) {
            sinyal.push({
                kutipan: 'indikasi kesulitan / siswa diam / mengantuk',
                tafsiran: 'Terdapat kendala pemahaman atau penurunan energi belajar siswa pada sesi tersebut.',
                tingkat_keyakinan: 'sedang'
            });
            hipotesis.push({
                pernyataan: 'Materi atau jam pembelajaran membutuhkan pendekatan variatif atau penguatan konsep dasar.',
                status: 'perlu_validasi'
            });
        }

        if (hipotesis.length === 0) {
            hipotesis.push({
                pernyataan: 'Proses KBM berjalan sesuai agenda pokok materi, namun dinamika keterlibatan siswa perlu diverifikasi lebih lanjut.',
                status: 'perlu_validasi'
            });
        }

        baseResult.analisis = {
            observasi_eksplisit: obs,
            sinyal_tersirat: sinyal,
            hipotesis: hipotesis,
            topik_utama: null,
            sentimen: null,
            kekuatan: null,
            saran_konkret: null
        };
        baseResult.keterbatasan_analisis = 'Informasi pada jurnal masih tergolong ringkas. Analisis ini merupakan hipotesis awal yang berlabel "perlu_validasi" dan belum mencakup evaluasi menyeluruh terhadap hasil belajar.';
        baseResult.catatan_untuk_guru = 'Catatan Anda telah mulai menangkap dinamika kelas. Menambahkan detail tentang bagaimana siswa merespons dan rencana tindak lanjut akan memperkaya refleksi Anda.';
    } else {
        // Mode: analisis_substantif
        const obs = [
            `Guru mengajarkan materi "${materi}" pada mata pelajaran ${mapel}.`,
            `Deskripsi kondisi kelas: "${sanitizedCatatan}".`
        ];

        const sinyal = [
            {
                kutipan: sanitizedCatatan.substring(0, Math.min(sanitizedCatatan.length, 90)),
                tafsiran: 'Guru memiliki kepedulian tinggi terhadap suasana belajar dan secara aktif mengamati respons peserta didik.',
                tingkat_keyakinan: 'tinggi'
            }
        ];

        const hipotesis = [
            {
                pernyataan: 'Interaksi pembelajaran berlangsung dinamis dengan keterlibatan aktif siswa.',
                status: 'perlu_validasi'
            },
            {
                pernyataan: 'Strategi pembelajaran yang diterapkan guru adaptif terhadap kondisi kelas di lapangan.',
                status: 'perlu_validasi'
            }
        ];

        const topik = [
            {
                label: `Pembahasan Materi: ${materi}`,
                kategori: 'materi',
                kutipan_pendukung: materi
            },
            {
                label: 'Observasi Dinamika & Respons Kelas',
                kategori: 'aktivitas',
                kutipan_pendukung: sanitizedCatatan.substring(0, Math.min(sanitizedCatatan.length, 60))
            }
        ];

        let sentimenLabel = 'positif';
        let sentimenSkor = 0.6;
        let nadaReflektif = 'reflektif';

        if (/kesulitan|tergesa|waktu kurang|mengantuk|bosan/i.test(sanitizedCatatan)) {
            sentimenLabel = 'netral';
            sentimenSkor = 0.2;
            nadaReflektif = 'reflektif';
        }

        baseResult.analisis = {
            observasi_eksplisit: obs,
            sinyal_tersirat: sinyal,
            hipotesis: hipotesis,
            topik_utama: topik,
            sentimen: {
                label: sentimenLabel,
                skor: sentimenSkor,
                nada_reflektif: nadaReflektif,
                justifikasi: 'Guru mencatat situasi kelas secara jujur, mengidentifikasi aspek yang berhasil maupun kendala, serta menunjukkan sikap reflektif.'
            },
            kekuatan: [
                'Guru mendokumentasikan dinamika kelas dan respons peserta didik secara deskriptif.',
                'Menunjukkan kepekaan pedagogik terhadap kebutuhan belajar siswa di kelas.',
                'Terdapat kesadaran evaluatif untuk penyempurnaan KBM berikutnya.'
            ],
            saran_konkret: [
                'Pertahankan pencatatan reflektif ini secara konsisten pada setiap pertemuan KBM.',
                'Untuk konsep yang dirasa menantang bagi siswa, sediakan 1 contoh kontekstual atau studi kasus di awal sesi.',
                'Lakukan verifikasi tindak lanjut pada pertemuan berikutnya untuk memastikan siswa yang sempat mengalami kendala sudah memahami materi.'
            ]
        };

        baseResult.keterbatasan_analisis = 'Analisis ini disusun berdasarkan jurnal laporan guru, bukan observasi langsung di dalam kelas. Seluruh temuan dan hipotesis tetap berstatus "perlu_validasi" bersama guru dan pihak kurikulum.';
        baseResult.catatan_untuk_guru = 'Jurnal Anda sangat kaya dan reflektif! Praktik pencatatan yang detail seperti ini sangat berharga untuk pengembangan profesionalisme dan peningkatan kualitas pembelajaran.';
    }

    return baseResult;
}

/**
 * 5. Agregasi Analisis Jurnal untuk Tim Kurikulum / Kepala Sekolah
 * @param {Array<Object>} journalList - Daftar jurnal yang telah dimuat
 * @returns {Object} Rangkuman insight kurikulum
 */
function aggregateCurriculumInsights(journalList = []) {
    if (!Array.isArray(journalList) || journalList.length === 0) {
        return {
            total_jurnal: 0,
            distribusi_level: { rendah: 0, sedang: 0, tinggi: 0 },
            rata_rata_skor: 0,
            ringkasan_kurikulum: 'Belum ada data jurnal untuk dianalisis.'
        };
    }

    let totalSkor = 0;
    const distribusi = { rendah: 0, sedang: 0, tinggi: 0 };
    const commonKeywords = {};
    const commonTopics = [];

    journalList.forEach(j => {
        const richness = evaluateJournalRichness(j);
        totalSkor += richness.skor;
        distribusi[richness.level]++;

        richness.detected_keywords.forEach(kw => {
            commonKeywords[kw] = (commonKeywords[kw] || 0) + 1;
        });

        if (j.materi && !commonTopics.includes(j.materi)) {
            if (commonTopics.length < 10) commonTopics.push(j.materi);
        }
    });

    const avgSkor = parseFloat((totalSkor / journalList.length).toFixed(1));
    const pctTinggi = Math.round((distribusi.tinggi / journalList.length) * 100);
    const pctRendah = Math.round((distribusi.rendah / journalList.length) * 100);

    // Sort kata kunci terbanyak
    const topKeywords = Object.entries(commonKeywords)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([kw, count]) => ({ kata_kunci: kw, frekuensi: count }));

    return {
        total_jurnal: journalList.length,
        rata_rata_skor: avgSkor,
        distribusi_level: distribusi,
        persentase: {
            rendah: pctRendah,
            sedang: Math.round((distribusi.sedang / journalList.length) * 100),
            tinggi: pctTinggi
        },
        kata_kunci_dominan: topKeywords,
        topik_terpantau: commonTopics,
        rekomendasi_kurikulum: pctRendah > 40
            ? 'Sebagian besar jurnal masih berada pada level rendah (hanya materi). Disarankan memberi dorongan kepada guru untuk mencatat respons siswa dan refleksi singkat saat submit jurnal.'
            : 'Kekayaan jurnal guru terpantau baik. Pola dinamika kelas dan tindak lanjut KBM mulai terdokumentasi secara konsisten.'
    };
}

module.exports = {
    SYSTEM_PROMPT_JIM,
    evaluateJournalRichness,
    anonymizeStudentNames,
    analyzeJournalWithGemini,
    generateFallbackAnalysis,
    aggregateCurriculumInsights
};
