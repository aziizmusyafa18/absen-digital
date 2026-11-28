const assert = require('assert');
require('dotenv').config();

const {
    evaluateJournalRichness,
    anonymizeStudentNames,
    analyzeJournalWithGemini,
    generateFallbackAnalysis,
    aggregateCurriculumInsights
} = require('./backend/utils/journalAnalystAI');

async function runJournalAITests() {
    console.log('🚀 Memulai Pengujian ADINDA Journal Intelligence Module (JIM v1.0)...\n');

    let passedTests = 0;
    let totalTests = 0;

    function test(name, fn) {
        totalTests++;
        try {
            fn();
            console.log(`✅ [PASS] ${name}`);
            passedTests++;
        } catch (err) {
            console.error(`❌ [FAIL] ${name}:`, err.message);
        }
    }

    async function testAsync(name, fn) {
        totalTests++;
        try {
            await fn();
            console.log(`✅ [PASS] ${name}`);
            passedTests++;
        } catch (err) {
            console.error(`❌ [FAIL] ${name}:`, err.message);
        }
    }

    // =========================================================================
    // TEST 1: Penilaian Kekayaan Input - Level RENDAH (Skor 1–3)
    // =========================================================================
    test('Penilaian Kekayaan Input: Level RENDAH (Mode: pemandu_refleksi)', () => {
        const inputJurnal = {
            materi: 'Persamaan linear satu variabel',
            catatan: '' // Kosong
        };

        const result = evaluateJournalRichness(inputJurnal);
        assert.strictEqual(result.level, 'rendah', 'Level harus rendah');
        assert.strictEqual(result.mode, 'pemandu_refleksi', 'Mode harus pemandu_refleksi');
        assert.ok(result.skor >= 1 && result.skor <= 3, `Skor harus antara 1-3, didapat: ${result.skor}`);
        console.log(`   -> Skor: ${result.skor}/10 | Mode: ${result.mode} | Alasan: ${result.alasan}`);
    });

    // =========================================================================
    // TEST 2: Penilaian Kekayaan Input - Level SEDANG (Skor 4–6)
    // =========================================================================
    test('Penilaian Kekayaan Input: Level SEDANG (Mode: analisis_terbatas)', () => {
        const inputJurnal = {
            materi: 'Sistem persamaan linear dua variabel',
            catatan: 'Beberapa siswa aktif dalam diskusi, tapi ada yang diam saja. Waktu presentasi kurang.'
        };

        const result = evaluateJournalRichness(inputJurnal);
        assert.strictEqual(result.level, 'sedang', 'Level harus sedang');
        assert.strictEqual(result.mode, 'analisis_terbatas', 'Mode harus analisis_terbatas');
        assert.ok(result.skor >= 4 && result.skor <= 6, `Skor harus antara 4-6, didapat: ${result.skor}`);
        console.log(`   -> Skor: ${result.skor}/10 | Mode: ${result.mode} | Alasan: ${result.alasan}`);
    });

    // =========================================================================
    // TEST 3: Penilaian Kekayaan Input - Level TINGGI (Skor 7–10)
    // =========================================================================
    test('Penilaian Kekayaan Input: Level TINGGI (Mode: analisis_substantif)', () => {
        const inputJurnal = {
            materi: 'Sistem persamaan linear dua variabel - metode substitusi',
            catatan: 'Saat penjelasan awal, sekitar 10 siswa tampak mengantuk karena jam pelajaran setelah olahraga. Saya mengubah pendekatan dengan memberi contoh kontekstual (harga jajan), dan siswa mulai fokus. Latihan terbimbing berjalan baik, 80% siswa bisa menyelesaikan 3 soal pertama. Diskusi kelompok menghasilkan 2 strategi berbeda. Waktu presentasi kurang 10 menit karena diskusi memanas. Untuk pertemuan berikutnya, saya akan memangkas jumlah kelompok menjadi 4 dan menambah latihan soal cerita.'
        };

        const result = evaluateJournalRichness(inputJurnal);
        assert.strictEqual(result.level, 'tinggi', 'Level harus tinggi');
        assert.strictEqual(result.mode, 'analisis_substantif', 'Mode harus analisis_substantif');
        assert.ok(result.skor >= 7 && result.skor <= 10, `Skor harus antara 7-10, didapat: ${result.skor}`);
        console.log(`   -> Skor: ${result.skor}/10 | Mode: ${result.mode} | Alasan: ${result.alasan}`);
    });

    // =========================================================================
    // TEST 4: Guardrail Anonimisasi Nama Siswa
    // =========================================================================
    test('Guardrail: Anonimisasi Nama Siswa dalam Catatan Jurnal', () => {
        const studentNames = ['Budi Pratama', 'Siti Rahma', 'Agus Susanto'];
        const text = 'Saat diskusi, Budi Pratama dan Siti Rahma sangat aktif, sedangkan ananda Agus Susanto perlu dibimbing.';
        
        const anonymized = anonymizeStudentNames(text, studentNames);
        assert.ok(!anonymized.includes('Budi Pratama'), 'Nama Budi Pratama harus dihilangkan');
        assert.ok(!anonymized.includes('Siti Rahma'), 'Nama Siti Rahma harus dihilangkan');
        assert.ok(!anonymized.includes('Agus Susanto'), 'Nama Agus Susanto harus dihilangkan');
        assert.ok(anonymized.includes('seorang siswa'), 'Harus diganti dengan frase anonim');
        console.log('   -> Teks anonim:', anonymized);
    });

    // =========================================================================
    // TEST 5: Validasi Skema JSON Output Mode A (Pemandu Refleksi)
    // =========================================================================
    test('Validasi Skema JSON Output Mode A (Pemandu Refleksi)', () => {
        const mockJurnal = {
            materi: 'Pengenalan Jaringan Komputer',
            catatan: '',
            mata_pelajaran: 'Teknologi Jaringan Kabel & Nirkabel'
        };

        const richness = evaluateJournalRichness(mockJurnal);
        const output = generateFallbackAnalysis(mockJurnal, richness, '');

        assert.strictEqual(output.mode, 'pemandu_refleksi', 'Mode harus pemandu_refleksi');
        assert.ok(output.richness, 'Harus ada objek richness');
        assert.strictEqual(output.richness.level, 'rendah');
        assert.ok(output.pemandu_refleksi, 'Mode A harus memiliki pemandu_refleksi');
        assert.ok(Array.isArray(output.pemandu_refleksi.pertanyaan_pemandu), 'pertanyaan_pemandu harus array');
        assert.ok(output.pemandu_refleksi.pertanyaan_pemandu.length >= 3, 'Minimal 3 pertanyaan pemandu');
        assert.ok(Array.isArray(output.pemandu_refleksi.area_belum_tercatat), 'area_belum_tercatat harus array');
        assert.strictEqual(output.analisis, null, 'Mode A harus memiliki analisis: null');
        assert.ok(output.keterbatasan_analisis.length > 20, 'Harus memuat keterbatasan analisis');
        assert.ok(output.catatan_untuk_guru.length > 10, 'Harus memuat catatan untuk guru');
    });

    // =========================================================================
    // TEST 6: Validasi Skema JSON Output Mode B (Analisis Terbatas)
    // =========================================================================
    test('Validasi Skema JSON Output Mode B (Analisis Terbatas)', () => {
        const mockJurnal = {
            materi: 'Topologi Jaringan',
            catatan: 'Beberapa siswa aktif dalam diskusi kelompok, tapi ada yang diam saja. Waktu presentasi kurang.',
            mata_pelajaran: 'Teknologi Jaringan'
        };

        const richness = evaluateJournalRichness(mockJurnal);
        const output = generateFallbackAnalysis(mockJurnal, richness, mockJurnal.catatan);

        assert.strictEqual(output.mode, 'analisis_terbatas');
        assert.strictEqual(output.richness.level, 'sedang');
        assert.strictEqual(output.pemandu_refleksi, null, 'Mode B tidak menampilkan pemandu_refleksi');
        assert.ok(output.analisis, 'Mode B harus memiliki objek analisis');
        assert.ok(Array.isArray(output.analisis.observasi_eksplisit), 'observasi_eksplisit harus array');
        assert.ok(Array.isArray(output.analisis.sinyal_tersirat), 'sinyal_tersirat harus array');
        assert.ok(Array.isArray(output.analisis.hipotesis), 'hipotesis harus array');
        output.analisis.hipotesis.forEach(h => {
            assert.strictEqual(h.status, 'perlu_validasi', 'Semua hipotesis Mode B harus berstatus perlu_validasi');
        });
        assert.strictEqual(output.analisis.topik_utama, null);
        assert.strictEqual(output.analisis.sentimen, null);
        assert.strictEqual(output.analisis.saran_konkret, null);
        assert.ok(output.keterbatasan_analisis.length > 20, 'Harus ada keterbatasan analisis');
    });

    // =========================================================================
    // TEST 7: Validasi Skema JSON Output Mode C (Analisis Substantif)
    // =========================================================================
    test('Validasi Skema JSON Output Mode C (Analisis Substantif)', () => {
        const mockJurnal = {
            materi: 'Konfigurasi Routing Dinamis OSPF',
            catatan: 'Siswa sangat antusias saat praktik di lab jaringan. Sekitar 85% siswa berhasil menyelesaikan konfigurasi router mikrotik dengan lancar. Kendala terjadi pada 15% siswa yang keliru memasukkan subnet mask. Saya memberikan penjelasan ulang dan modul ringkas. Untuk pertemuan berikutnya, saya akan menyiapkan latihan troubleshooting subnetting.',
            mata_pelajaran: 'Administrasi Infrastruktur Jaringan'
        };

        const richness = evaluateJournalRichness(mockJurnal);
        const output = generateFallbackAnalysis(mockJurnal, richness, mockJurnal.catatan);

        assert.strictEqual(output.mode, 'analisis_substantif');
        assert.strictEqual(output.richness.level, 'tinggi');
        assert.ok(output.analisis, 'Harus ada objek analisis');
        assert.ok(Array.isArray(output.analisis.topik_utama), 'topik_utama harus array');
        assert.ok(output.analisis.sentimen, 'Mode C harus memuat analisis sentimen');
        assert.ok(['positif', 'netral', 'negatif', 'tidak_dapat_disimpulkan'].includes(output.analisis.sentimen.label));
        assert.ok(Array.isArray(output.analisis.kekuatan), 'kekuatan harus array');
        assert.ok(Array.isArray(output.analisis.saran_konkret), 'saran_konkret harus array');
        assert.ok(output.analisis.saran_konkret.length >= 2, 'Minimal 2 saran konkret');
        assert.ok(output.keterbatasan_analisis.length > 20);
    });

    // =========================================================================
    // TEST 8: Uji Agregasi Insight Kurikulum
    // =========================================================================
    test('Uji Agregasi Insight Kurikulum', () => {
        const sampleJournals = [
            { materi: 'Aljabar', catatan: '' },
            { materi: 'Geometri', catatan: 'Beberapa siswa aktif dalam diskusi, tapi ada yang diam saja. Waktu presentasi kurang.' },
            { materi: 'Statistika', catatan: 'Praktik berjalan lancar, 80% siswa antusias berdiskusi. Untuk pertemuan berikutnya saya akan menambah latihan soal cerita.' }
        ];

        const insights = aggregateCurriculumInsights(sampleJournals);
        assert.strictEqual(insights.total_jurnal, 3);
        assert.strictEqual(insights.distribusi_level.rendah, 1);
        assert.strictEqual(insights.distribusi_level.sedang, 1);
        assert.strictEqual(insights.distribusi_level.tinggi, 1);
        assert.ok(insights.rata_rata_skor > 0);
        assert.ok(Array.isArray(insights.kata_kunci_dominan));
        console.log('   -> Rata-rata skor kurikulum:', insights.rata_rata_skor);
        console.log('   -> Rekomendasi kurikulum:', insights.rekomendasi_kurikulum);
    });

    // =========================================================================
    // TEST 9: Pengujian Eksekusi dengan Gemini AI (Live / Fallback)
    // =========================================================================
    await testAsync('Pengujian Eksekusi analyzeJournalWithGemini', async () => {
        const mockJurnal = {
            id: 101,
            materi: 'Pemrograman Web - JavaScript Async Await',
            mata_pelajaran: 'Pemrograman Web dan Perangkat Bergerak',
            catatan: 'Beberapa siswa bingung dengan konsep Promise dan callback. Setelah demonstrasi contoh fetch API, pemahaman membaik.',
            Kelas: { nama: 'XII RPL 1' },
            Guru: { nama: 'Pak Hendra', mapel: 'Pemrograman Web' }
        };

        const result = await analyzeJournalWithGemini(mockJurnal);
        assert.ok(result, 'Hasil tidak boleh null');
        assert.ok(result.mode, 'Harus memiliki mode');
        assert.ok(result.richness, 'Harus memiliki richness');
        assert.ok(result.keterbatasan_analisis, 'Harus memiliki keterbatasan_analisis');
        assert.ok(result.catatan_untuk_guru, 'Harus memiliki catatan_untuk_guru');
        console.log('   -> Sumber analisis:', result.source);
        console.log('   -> Mode terpilih:', result.mode);
        console.log('   -> Skor kekayaan:', result.richness.skor);
        console.log('   -> Ringkasan:', result.ringkasan_jurnal);
    });

    console.log(`\n========================================`);
    console.log(`HASIL AKHIR PENGUJIAN: ${passedTests}/${totalTests} PASS`);
    console.log(`========================================\n`);

    if (passedTests === totalTests) {
        console.log('Semua pengujian berhasil diselesaikan.');
    } else {
        process.exitCode = 1;
    }
}

runJournalAITests().catch(err => {
    console.error('Fatal test error:', err);
    process.exit(1);
});
