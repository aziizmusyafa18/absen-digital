const { generateGeminiText, TTLCache } = require('./aiClient');

const jimAnalysisCache = new TTLCache(200);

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
Kapan digunakan: Skor 1–3. Jurnal hanya berisi materi, atau catatan kondisi kelas masih sangat singkat/minim (misalnya "siswa banyak yang tidur", "kelas ramai", "siswa pasif").
Yang HARUS Anda lakukan:
1. Akui secara eksplisit catatan singkat yang sudah ditulis guru (jika ada), atau nyatakan bila catatan kondisi kelas masih kosong/minim sehingga analisis mendalam belum dapat dilakukan.
2. Nyatakan bahwa evaluasi menyeluruh atas kualitas pembelajaran BELUM dapat disimpulkan secara penuh.
3. Berikan 3–4 pertanyaan pemandu reflektif yang dipersonalisasi berdasarkan materi/aktivitas DAN catatan singkat guru (misalnya bila guru menulis "siswa banyak yang tidur", gali penyebabnya apakah jam rawan ngantuk, materi padat, atau metode ceramah terlalu panjang).
4. WAJIB berikan 3–5 saran konkret, kreatif, dan aplikatif di field "saran_suasana_kelas" tentang cara membuat suasana kelas menjadi lebih SERU, interaktif, dan menggugah semangat belajar sesuai kondisi yang tertulis (contoh nyata: ice breaking singkat 2-3 menit, mini-game edukatif/kompetisi kelompok, kuis interaktif berpoin seperti Kahoot/Quizizz/tebak cepat, tantangan berpasangan, atau variasi aktivitas praktik agar siswa tidak mengantuk/bosan dan kualitas KBM meningkat).
5. JANGAN memberikan skor numerik kualitas mengajar guru atau menyalahkan guru/siswa.
6. JANGAN mengarang fakta kejadian di kelas yang tidak tertulis.
7. Pada "catatan_untuk_guru", selain mendorong guru mencatat detail kondisi kelas di pertemuan berikutnya, berikan juga semangat serta dorongan positif untuk mencoba aktivitas kelas yang lebih seru dan interaktif.
Output: "analisis": null, "pemandu_refleksi" terisi lengkap (termasuk "saran_suasana_kelas").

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
    "saran_suasana_kelas": [string],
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
        'antusias', 'bosan', 'mengantuk', 'ngantuk', 'tidur', 'tertidur', 'ketiduran',
        'lesu', 'lemas', 'jenuh', 'aktif', 'pasif', 'bertanya', 'tanya', 'diam',
        'fokus', 'kurang fokus', 'tidak fokus', 'ramai', 'ribut', 'gaduh', 'berisik',
        'mengobrol', 'ngobrol', 'main hp', 'semangat', 'antusiasme', 'perhatian',
        'merespon', 'merespons'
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
 * 2b. Metadata eksekusi JIM untuk pencatatan log (tidak ikut tersimpan di ai_analisis).
 */
function buildJimMeta(result, richness, startedAt, extra = {}) {
    const r = (result && result.richness) || richness || {};
    const skor = Number(r.skor);
    return {
        skor_kekayaan: Number.isFinite(skor) ? Math.max(0, Math.min(10, Math.round(skor))) : 0,
        level_kekayaan: r.level || 'rendah',
        mode: (result && result.mode) || (richness && richness.mode) || 'pemandu_refleksi',
        is_fallback: Boolean(extra.isFallback),
        fallback_reason: extra.fallbackReason || null,
        sumber: result && result.source ? String(result.source).slice(0, 160) : null,
        model_ai: extra.model ? String(extra.model).slice(0, 80) : null,
        waktu_pemrosesan_ms: Math.max(0, Math.round(Date.now() - startedAt))
    };
}

function attachJimMeta(result, meta) {
    if (result && typeof result === 'object') {
        Object.defineProperty(result, '__jimMeta', {
            value: meta,
            enumerable: false,
            configurable: true,
            writable: true
        });
    }
    return result;
}

/**
 * 3. Analisis Jurnal menggunakan Gemini AI (dengan prompt adaptif JIM v1.0)
 * @param {Object} jurnal - Data jurnal { id, materi, mata_pelajaran, catatan, Kelas, Guru, Absensis, ... }
 * @param {Object} [options] - Opsi tambahan { studentNames, forceFallback }
 * @returns {Promise<Object>} Output analisis JSON terstruktur
 */
async function analyzeJournalWithGemini(jurnal, options = {}) {
    const startedAt = Date.now();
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
        const fallbackResult = generateFallbackAnalysis(jurnal, richness, sanitizedCatatan);
        return attachJimMeta(fallbackResult, buildJimMeta(fallbackResult, richness, startedAt, {
            isFallback: true,
            fallbackReason: options.forceFallback ? 'dipaksa_fallback' : 'api_key_tidak_tersedia'
        }));
    }

    const cacheKey = `jim:${jurnal.id || 'preview'}:${richness.skor}:${sanitizedCatatan.length}`;
    if (!options.force && jurnal.id) {
        const cached = jimAnalysisCache.get(cacheKey);
        if (cached) {
            // Salinan tanpa metadata agar cache hit tidak tercatat sebagai eksekusi baru.
            return { ...cached };
        }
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

    let fallbackReason = 'respons_tidak_valid';
    try {
        const { text: responseText, model: modelName } = await generateGeminiText(userPrompt, {
            systemInstruction: SYSTEM_PROMPT_JIM,
            timeoutMs: 10000,
            temperature: 0.25,
            maxOutputTokens: 1600,
            tag: 'JIM AI'
        });

        const parsed = extractAndValidateJson(responseText, richness, jurnal, sanitizedCatatan);
        if (parsed) {
            const finalResult = {
                source: `gemini_ai (${modelName})`,
                ...parsed
            };
            if (jurnal.id) jimAnalysisCache.set(cacheKey, finalResult, 10 * 60 * 1000);
            return attachJimMeta(finalResult, buildJimMeta(finalResult, richness, startedAt, {
                isFallback: false,
                model: modelName
            }));
        }
    } catch (err) {
        fallbackReason = 'gemini_error';
        console.warn(`[JIM AI] Panggilan Gemini gagal (${err?.message}). Menggunakan generator fallback berbasis aturan.`);
    }

    const fallbackResult = generateFallbackAnalysis(jurnal, richness, sanitizedCatatan);
    if (jurnal.id) jimAnalysisCache.set(cacheKey, fallbackResult, 2 * 60 * 1000);
    return attachJimMeta(fallbackResult, buildJimMeta(fallbackResult, richness, startedAt, {
        isFallback: true,
        fallbackReason
    }));
}

/**
 * Membangun panduan refleksi + ide membuat suasana kelas seru untuk Mode A (Pemandu Refleksi)
 * berdasarkan materi, mapel, dan catatan singkat guru.
 */
function buildModeAReflectionGuide(jurnal, sanitizedCatatan = '') {
    const mapel = jurnal.mata_pelajaran || (jurnal.Guru ? jurnal.Guru.mapel : 'Mata Pelajaran');
    const materi = jurnal.materi || 'Materi KBM';
    const note = (sanitizedCatatan || '').trim();

    const isSleepyOrBored = /(tidur|tertidur|ketiduran|mengantuk|ngantuk|lemas|lesu|bosan|jenuh|capek|lelah)/i.test(note);
    const isNoisyOrDistracted = /(ramai|ribut|gaduh|berisik|ngobrol|mengobrol|main\s*hp|tidak\s*fokus|kurang\s*fokus)/i.test(note);
    const isPassiveOrConfused = /(pasif|diam|bingung|sulit|kesulitan|susah|kurang\s*paham|tidak\s*paham|keliru)/i.test(note);
    const isTimePressed = /(waktu|tergesa|kurang\s*waktu|belum\s*selesai|habis)/i.test(note);

    let pertanyaanPemandu = [];
    let saranSuasanaKelas = [];
    let areaBelumTercatat = [];
    let keterbatasan = '';
    let catatanUntukGuru = '';

    if (isSleepyOrBored) {
        pertanyaanPemandu = [
            `Pada bagian mana saat membahas "${materi}" siswa mulai terlihat mengantuk atau tertidur (awal, tengah, atau akhir sesi)?`,
            `Apakah kondisi tersebut terjadi pada jam pelajaran rawan lelah (misalnya setelah istirahat atau jam siang), atau saat metode pembelajaran masih didominasi penjelasan satu arah?`,
            `Menurut Anda, bagian materi "${materi}" mana yang paling membutuhkan contoh nyata, visualisasi, atau aktivitas fisik agar siswa kembali terjaga?`,
            `Aktivitas selingan singkat apa yang paling realistis Anda coba di pertemuan ${mapel} berikutnya untuk mengembalikan fokus kelas?`
        ];
        saranSuasanaKelas = [
            `Ice Breaking & Peregangan 2–3 Menit: Ajak siswa berdiri sejenak melakukan peregangan ringan atau permainan fokus cepat (seperti tepuk konsentrasi atau tebak kata singkat) begitu tanda kantuk mulai terlihat.`,
            `Kuis Interaktif Berhadiah Poin: Ubah latihan "${materi}" menjadi kuis cepat yang seru menggunakan Quizizz, Kahoot, atau adu cepat angkat kartu antar-baris agar adrenalin dan antusiasme siswa naik.`,
            `Mini-Game Kelompok / Estafet Soal: Bagi siswa ke tim kecil (3–4 orang) untuk lomba estafet menyelesaikan tantangan singkat terkait "${materi}" supaya siswa aktif bergerak dan berdiskusi.`,
            `Pecah Penjelasan Jadi Segmen 10–15 Menit: Hindari ceramah terlalu panjang; selingi penjelasan inti dengan studi kasus singkat, video pemantik, atau diskusi berpasangan (think-pair-share) agar suasana kelas lebih hidup.`
        ];
        areaBelumTercatat = [
            'Jam atau momen spesifik saat siswa mulai mengantuk',
            'Metode penyampaian yang digunakan di kelas',
            'Respons setelah upaya pengondisian kelas (jika ada)',
            'Rencana variasi aktivitas untuk pertemuan berikutnya'
        ];
        keterbatasan = `Catatan guru masih sangat singkat ("${note}"), sehingga penyebab utama siswa mengantuk atau tertidur belum dapat dipastikan. Rekomendasi di atas disusun sebagai pemantik refleksi dan ide penyegaran suasana kelas.`;
        catatanUntukGuru = 'Terima kasih sudah jujur mencatat kondisi siswa di kelas! Rasa kantuk dan jenuh adalah sinyal alami bahwa kelas butuh penyegaran ritme. Mencoba 1 mini-game atau kuis singkat pada pertemuan berikutnya bisa membuat kelas jauh lebih seru dan meningkatkan kualitas belajar mengajar. Jangan lupa catat hasilnya di jurnal nanti!';
    } else if (isNoisyOrDistracted) {
        pertanyaanPemandu = [
            `Pada kegiatan apa suasana kelas menjadi ramai atau siswa kurang fokus saat mempelajari "${materi}"?`,
            `Apakah keramaian muncul karena siswa bingung dengan instruksi tugas, sudah selesai lebih cepat, atau energi mereka belum tersalurkan ke aktivitas terstruktur?`,
            `Bagaimana respons siswa ketika Anda memberi aba-aba fokus atau mengalihkan perhatian mereka kembali ke materi?`,
            `Aturan main atau tantangan kelas seperti apa yang bisa menyalurkan energi siswa agar tetap seru namun terarah pada "${materi}"?`
        ];
        saranSuasanaKelas = [
            `Salurkan Energi Lewat Game Kompetitif: Ubah energi kelas yang ramai menjadi lomba tim terstruktur, misalnya "Cerdas Cermat Cepat" atau misi tantangan kelompok seputar "${materi}" dengan batas waktu jelas.`,
            `Permainan Aba-Aba Fokus (Attention Grabber): Gunakan sinyal interaktif yang menyenangkan (seperti tepuk berpola atau call-and-response) untuk menenangkan kelas tanpa perlu menegur berulang kali.`,
            `Bagi Peran Jelas dalam Tim: Saat diskusi atau praktik "${materi}", beri setiap anggota peran spesifik (ketua, pencatat, penyaji, pencari ide) agar tidak ada siswa yang menganggur dan mengobrol di luar topik.`,
            `Tantangan Berbatas Waktu + Papan Skor: Pasang timer singkat (5–7 menit) untuk tiap tugas mikro dan beri poin keaktifan bagi kelompok yang paling kompak dan tepat waktu.`
        ];
        areaBelumTercatat = [
            'Pemicu kelas menjadi ramai atau kurang fokus',
            'Bentuk aktivitas belajar saat kejadian berlangsung',
            'Strategi pengondisian yang sudah dicoba',
            'Rencana pengelolaan kelas pada sesi berikutnya'
        ];
        keterbatasan = `Catatan guru masih singkat ("${note}"), sehingga pemicu keramaian atau kurangnya fokus siswa belum teridentifikasi secara detail. Panduan disusun untuk membantu refleksi dan penyaluran energi kelas secara positif.`;
        catatanUntukGuru = 'Kelas yang ramai sering kali menandakan siswa punya energi besar yang siap diarahkan! Dengan mengubah sesi menjadi tantangan kelompok atau kuis berwaktu singkat, energi tersebut bisa menjadi bahan bakar belajar yang seru dan produktif.';
    } else if (isPassiveOrConfused) {
        pertanyaanPemandu = [
            `Bagian konsep mana dari materi "${materi}" yang tampak paling membuat siswa ragu, diam, atau mengalami kebingungan?`,
            `Apakah siswa pasif karena materi terasa terlalu abstrak, atau karena mereka masih sungkan bertanya secara langsung di depan kelas?`,
            `Jika materi "${materi}" dihubungkan dengan contoh sehari-hari atau simulasi sederhana, contoh apa yang paling dekat dengan dunia siswa?`,
            `Bentuk aktivitas berisiko rendah apa (misalnya kerja berpasangan atau kuis singkat) yang dapat membuat siswa lebih berani berpartisipasi?`
        ];
        saranSuasanaKelas = [
            `Kuis Tebak Benar–Salah / Kartu Warna: Ajak seluruh siswa serentak mengangkat kartu atau jari untuk menjawab pertanyaan ringan tentang "${materi}" agar siswa yang pemalu tetap ikut berpartisipasi tanpa takut salah.`,
            `Permainan Berpasangan (Think–Pair–Share): Minta siswa berdiskusi 2 menit dengan teman sebangku sebelum menjawab; cara ini mencairkan suasana kaku dan membuat siswa lebih percaya diri bersuara.`,
            `Game "Cari Pasangan Konsep & Contoh": Siapkan kartu/potongan istilah dan contoh penerapan "${materi}" lalu ajak siswa mencocokkannya secara seru dalam kelompok kecil.`,
            `Mulai dengan Analogi Seru & Kontekstual: Buka penjelasan dengan tebakan atau kasus nyata dari keseharian siswa sebelum masuk ke teori teknis agar kelas langsung penasaran.`
        ];
        areaBelumTercatat = [
            'Sub-topik yang paling membingungkan siswa',
            'Proporsi siswa yang aktif vs pasif',
            'Pertanyaan atau miskonsepsi yang muncul',
            'Rencana penguatan atau pendampingan lanjutan'
        ];
        keterbatasan = `Catatan guru masih ringkas ("${note}"), sehingga letak kesulitan atau alasan siswa bersikap pasif belum terurai rinci.`;
        catatanUntukGuru = 'Kepekaan Anda melihat siswa yang diam atau bingung adalah langkah awal yang hebat! Menghadirkan kuis ringan tanpa tekanan atau permainan berpasangan bisa mencairkan kelas dan membantu siswa lebih berani bertanya.';
    } else if (isTimePressed) {
        pertanyaanPemandu = [
            `Tahapan KBM mana pada materi "${materi}" yang paling banyak menyita waktu hingga sesi terasa tergesa?`,
            `Bagian inti mana dari "${materi}" yang sudah dipahami siswa dan bagian mana yang perlu dilanjutkan pada pertemuan berikutnya?`,
            `Bagaimana cara menata alokasi waktu pembuka, inti, dan penutup agar siswa tetap mendapatkan pengalaman belajar yang utuh?`
        ];
        saranSuasanaKelas = [
            `Kuis Pemantik Kilat 3 Menit di Awal: Gunakan 3 pertanyaan cepat di awal jam untuk mengulas materi sebelumnya sekaligus membangkitkan suasana seru tanpa memakan waktu lama.`,
            `Exit Ticket Seru di Akhir Sesi: Sisakan 3 menit terakhir untuk kuis kilat 1 soal atau refleksi singkat ("1 hal baru hari ini") sebagai penutup yang berkesan meski waktu padat.`,
            `Sistem Stasiun / Kartu Tantangan Singkat: Bagi latihan "${materi}" menjadi 2–3 pos tantangan ringkas berdurasi 5 menit per pos agar ritme belajar terasa dinamis dan tepat waktu.`
        ];
        areaBelumTercatat = [
            'Tahapan pembelajaran yang memakan waktu berlebih',
            'Tingkat ketercapaian tujuan belajar hari ini',
            'Rencana kelanjutan materi pada pertemuan berikutnya'
        ];
        keterbatasan = `Catatan guru masih ringkas ("${note}"), sehingga distribusi waktu tiap tahapan KBM belum terlihat secara menyeluruh.`;
        catatanUntukGuru = 'Terima kasih telah mencatat kendala waktu dalam jurnal! Dengan menyisipkan mini-kuis pembuka dan penutup 3 menit, kelas tetap terasa seru dan terstruktur meski durasi belajar padat.';
    } else {
        pertanyaanPemandu = [
            `Bagaimana respons dan antusiasme siswa saat mempelajari materi "${materi}"? Apakah ada konsep yang paling sering ditanyakan?`,
            `Metode atau aktivitas pembelajaran apa yang Anda gunakan hari ini (misalnya ceramah, diskusi, game, atau praktik), dan seberapa aktif siswa terlibat?`,
            `Berapa perkiraan proporsi siswa yang sudah memahami materi "${materi}" dibandingkan yang masih memerlukan pendampingan?`,
            `Aktivitas interaktif apa yang ingin Anda tambahkan pada pertemuan ${mapel} berikutnya agar suasana kelas semakin hidup dan bermakna?`
        ];
        saranSuasanaKelas = [
            `Ice Breaking Pemantik Rasa Ingin Tahu: Buka kelas 3 menit dengan teka-teki, polling singkat, atau fakta unik yang berkaitan dengan "${materi}" agar perhatian siswa langsung terkunci sejak awal.`,
            `Kuis Interaktif Singkat (Kahoot / Quizizz / Tebak Cepat): Sisipkan 3–5 soal kuis ringan di tengah atau akhir sesi dengan sistem poin atau apresiasi sederhana supaya kelas terasa lebih seru dan kompetitif secara sehat.`,
            `Mini-Game Kelompok / Studi Kasus Nyata: Ajak siswa berkelompok memecahkan tantangan singkat atau simulasi kasus nyata terkait "${materi}" agar mereka belajar sambil berinteraksi aktif.`,
            `Variasikan Ritme Belajar: Padukan penjelasan singkat (maksimal 10–15 menit) dengan tanya jawab berhadiah poin atau praktik langsung agar siswa tidak cepat jenuh.`
        ];
        areaBelumTercatat = [
            'Kondisi dinamika dan energi suasana kelas',
            'Respons dan tingkat keaktifan siswa',
            'Hambatan atau kendala selama KBM',
            'Rencana aktivitas dan tindak lanjut pertemuan berikutnya'
        ];
        keterbatasan = note
            ? `Catatan kondisi kelas masih sangat ringkas ("${note}"), sehingga analisis kualitas pembelajaran secara mendalam belum dapat dilakukan.`
            : 'Jurnal belum memuat catatan kondisi kelas atau respons siswa, sehingga analisis kualitas pembelajaran secara mendalam belum dapat dilakukan.';
        catatanUntukGuru = 'Jurnal Anda telah mencatat materi dan jadwal KBM dengan rapi! Selain menambahkan catatan singkat respons siswa di pertemuan berikutnya, coba sisipkan ice breaking, game kelompok, atau kuis singkat agar suasana kelas semakin seru dan kualitas belajar mengajar makin meningkat.';
    }

    return {
        pemandu_refleksi: {
            pertanyaan_pemandu: pertanyaanPemandu,
            saran_suasana_kelas: saranSuasanaKelas,
            area_belum_tercatat: areaBelumTercatat
        },
        keterbatasan_analisis: keterbatasan,
        catatan_untuk_guru: catatanUntukGuru
    };
}

/**
 * Pastikan hasil Mode A (termasuk cache lama di DB) selalu memiliki saran_suasana_kelas.
 */
function ensureModeASuggestions(analysis, jurnal = {}) {
    if (!analysis || analysis.mode !== 'pemandu_refleksi') {
        return analysis;
    }

    const sanitizedCatatan = anonymizeStudentNames(jurnal.catatan || '');
    const guide = buildModeAReflectionGuide(jurnal, sanitizedCatatan);
    const pr = analysis.pemandu_refleksi || {};

    const hasFunSuggestions = Array.isArray(pr.saran_suasana_kelas) && pr.saran_suasana_kelas.length > 0;
    const hasGuidingQuestions = Array.isArray(pr.pertanyaan_pemandu) && pr.pertanyaan_pemandu.length > 0;
    const hasUnrecordedAreas = Array.isArray(pr.area_belum_tercatat) && pr.area_belum_tercatat.length > 0;

    return {
        ...analysis,
        pemandu_refleksi: {
            pertanyaan_pemandu: hasGuidingQuestions ? pr.pertanyaan_pemandu : guide.pemandu_refleksi.pertanyaan_pemandu,
            saran_suasana_kelas: hasFunSuggestions ? pr.saran_suasana_kelas : guide.pemandu_refleksi.saran_suasana_kelas,
            area_belum_tercatat: hasUnrecordedAreas ? pr.area_belum_tercatat : guide.pemandu_refleksi.area_belum_tercatat
        }
    };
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
        const firstBrace = cleanText.indexOf('{');
        const lastBrace = cleanText.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace > firstBrace) {
            cleanText = cleanText.slice(firstBrace, lastBrace + 1);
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

        return ensureModeASuggestions(data, { ...jurnal, catatan: sanitizedCatatan });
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
        const guide = buildModeAReflectionGuide(jurnal, sanitizedCatatan);
        baseResult.pemandu_refleksi = guide.pemandu_refleksi;
        baseResult.keterbatasan_analisis = guide.keterbatasan_analisis;
        baseResult.catatan_untuk_guru = guide.catatan_untuk_guru;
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
    buildModeAReflectionGuide,
    ensureModeASuggestions,
    analyzeJournalWithGemini,
    generateFallbackAnalysis,
    aggregateCurriculumInsights
};
