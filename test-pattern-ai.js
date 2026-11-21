const assert = require('assert');
require('dotenv').config();
const {
    calculateAttendanceStatistics,
    detectHeuristicPatterns,
    analyzeAttendanceWithGemini,
    getStudentAttendanceData
} = require('./backend/utils/attendancePatternAI');
const { Siswa, Kelas } = require('./backend/models');

async function runTests() {
    console.log('🚀 Memulai Pengujian Deteksi Pola & Peringatan Dini Siswa Berisiko (AI BK & Wali Kelas)...\n');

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
    // TEST 1: Deteksi Pola Hari Senin (Monday Syndrome)
    // =========================================================================
    test('Deteksi Pola Sering Absen Hari Senin', () => {
        const startDate = new Date('2026-10-01T00:00:00Z');
        const endDate = new Date('2026-10-28T23:59:59Z');

        // Simulasi 4 hari Senin berturut-turut alpa, hari lain hadir
        const mockRecords = [
            // Senin 1 (alpa)
            { status: 'tanpa_ket', Jurnal: { tanggal: '2026-10-05T08:00:00Z', mata_pelajaran: 'Matematika' } },
            { status: 'hadir', Jurnal: { tanggal: '2026-10-06T08:00:00Z', mata_pelajaran: 'Bahasa Indonesia' } },
            // Senin 2 (alpa)
            { status: 'tanpa_ket', Jurnal: { tanggal: '2026-10-12T08:00:00Z', mata_pelajaran: 'Matematika' } },
            { status: 'hadir', Jurnal: { tanggal: '2026-10-13T08:00:00Z', mata_pelajaran: 'Bahasa Indonesia' } },
            // Senin 3 (alpa)
            { status: 'tanpa_ket', Jurnal: { tanggal: '2026-10-19T08:00:00Z', mata_pelajaran: 'Matematika' } },
            { status: 'hadir', Jurnal: { tanggal: '2026-10-20T08:00:00Z', mata_pelajaran: 'Bahasa Indonesia' } },
            // Senin 4 (alpa)
            { status: 'tanpa_ket', Jurnal: { tanggal: '2026-10-26T08:00:00Z', mata_pelajaran: 'Matematika' } },
            { status: 'hadir', Jurnal: { tanggal: '2026-10-27T08:00:00Z', mata_pelajaran: 'Bahasa Indonesia' } }
        ];

        const stats = calculateAttendanceStatistics(mockRecords, startDate, endDate, 4);
        assert.strictEqual(stats.distribusi_hari['Senin'].tanpa_ket, 4, 'Alpa hari Senin harus 4');
        assert.strictEqual(stats.total_alpa, 4, 'Total alpa harus 4');

        const heuristic = detectHeuristicPatterns(stats);
        const seninPattern = heuristic.patterns.find(p => p.kode === 'SENIN_SYNDROME');
        assert.ok(seninPattern, 'Harus mendeteksi pola SENIN_SYNDROME');
        console.log('   -> Pola terdeteksi:', seninPattern.nama);
    });

    // =========================================================================
    // TEST 2: Deteksi Pola Penurunan Kehadiran Bertahap (Gradual Decline)
    // =========================================================================
    test('Deteksi Pola Penurunan Kehadiran Bertahap (Gradual Decline)', () => {
        const startDate = new Date('2026-10-01T00:00:00Z');
        const endDate = new Date('2026-10-28T23:59:59Z');

        // Week 1 (Oct 1-7): 100% hadir
        // Week 2 (Oct 8-14): 75% hadir
        // Week 3 (Oct 15-21): 50% hadir
        // Week 4 (Oct 22-28): 0% hadir (sering alpa)
        const mockRecords = [
            // W1
            { status: 'hadir', Jurnal: { tanggal: '2026-10-02T08:00:00Z' } },
            { status: 'hadir', Jurnal: { tanggal: '2026-10-05T08:00:00Z' } },
            // W2
            { status: 'hadir', Jurnal: { tanggal: '2026-10-09T08:00:00Z' } },
            { status: 'tanpa_ket', Jurnal: { tanggal: '2026-10-12T08:00:00Z' } },
            // W3
            { status: 'hadir', Jurnal: { tanggal: '2026-10-16T08:00:00Z' } },
            { status: 'tanpa_ket', Jurnal: { tanggal: '2026-10-19T08:00:00Z' } },
            // W4
            { status: 'tanpa_ket', Jurnal: { tanggal: '2026-10-23T08:00:00Z' } },
            { status: 'tanpa_ket', Jurnal: { tanggal: '2026-10-26T08:00:00Z' } }
        ];

        const stats = calculateAttendanceStatistics(mockRecords, startDate, endDate, 4);
        assert.ok(stats.tren_mingguan[0].persentase_hadir > stats.tren_mingguan[3].persentase_hadir, 'Minggu 1 harus lebih tinggi dari Minggu 4');

        const heuristic = detectHeuristicPatterns(stats);
        const declinePattern = heuristic.patterns.find(p => p.kode === 'PENURUNAN_BERTAHAP');
        assert.ok(declinePattern, 'Harus mendeteksi pola PENURUNAN_BERTAHAP');
        console.log('   -> Pola terdeteksi:', declinePattern.nama);
    });

    // =========================================================================
    // TEST 3: Deteksi Rule Alpa 3 Kali Berturut-turut
    // =========================================================================
    test('Deteksi Alpa 3 Kali Berturut-turut', () => {
        const startDate = new Date('2026-10-01T00:00:00Z');
        const endDate = new Date('2026-10-28T23:59:59Z');

        const mockRecords = [
            { status: 'hadir', Jurnal: { tanggal: '2026-10-02T08:00:00Z' } },
            { status: 'tanpa_ket', Jurnal: { tanggal: '2026-10-05T08:00:00Z' } },
            { status: 'tanpa_ket', Jurnal: { tanggal: '2026-10-06T08:00:00Z' } },
            { status: 'tanpa_ket', Jurnal: { tanggal: '2026-10-07T08:00:00Z' } },
            { status: 'hadir', Jurnal: { tanggal: '2026-10-08T08:00:00Z' } }
        ];

        const stats = calculateAttendanceStatistics(mockRecords, startDate, endDate, 4);
        assert.strictEqual(stats.max_streak_alpa, 3, 'Streak alpa maksimal harus 3');

        const heuristic = detectHeuristicPatterns(stats);
        const streakPattern = heuristic.patterns.find(p => p.kode === 'ALPA_BERTURUT');
        assert.ok(streakPattern, 'Harus mendeteksi pola ALPA_BERTURUT');
        console.log('   -> Pola terdeteksi:', streakPattern.nama);
    });

    // =========================================================================
    // TEST 4: Pengujian Integrasi Gemini AI Secara Nyata
    // =========================================================================
    await testAsync('Pengujian Analisis Gemini AI pada Pola Absensi Siswa', async () => {
        const mockStudentData = {
            siswa: {
                id: 999,
                nama: 'Ahmad Siswa Uji',
                nis: '12345',
                kelas: 'XII TJKT A',
                no_hp_ortu: '081234567890'
            },
            periode: {
                minggu: 4,
                dari: '2026-10-01',
                sampai: '2026-10-28'
            },
            stats: {
                total_sesi: 16,
                total_hadir: 9,
                total_izin: 2,
                total_alpa: 5,
                persentase_hadir: 56,
                persentase_alpa: 31,
                streak_alpa_terakhir: 3,
                max_streak_alpa: 3,
                distribusi_hari: {
                    'Senin': { hadir: 0, izin: 0, tanpa_ket: 4, total: 4 },
                    'Selasa': { hadir: 3, izin: 0, tanpa_ket: 0, total: 3 },
                    'Rabu': { hadir: 2, izin: 1, tanpa_ket: 0, total: 3 },
                    'Kamis': { hadir: 2, izin: 1, tanpa_ket: 0, total: 3 },
                    'Jumat': { hadir: 2, izin: 0, tanpa_ket: 1, total: 3 }
                },
                tren_mingguan: [
                    { minggu_ke: 1, label: 'Minggu 1', hadir: 4, izin: 0, tanpa_ket: 0, total: 4, persentase_hadir: 100 },
                    { minggu_ke: 2, label: 'Minggu 2', hadir: 3, izin: 0, tanpa_ket: 1, total: 4, persentase_hadir: 75 },
                    { minggu_ke: 3, label: 'Minggu 3', hadir: 2, izin: 1, tanpa_ket: 1, total: 4, persentase_hadir: 50 },
                    { minggu_ke: 4, label: 'Minggu 4', hadir: 0, izin: 1, tanpa_ket: 3, total: 4, persentase_hadir: 0 }
                ],
                distribusi_mapel: {
                    'Matematika': { hadir: 1, izin: 0, tanpa_ket: 3, total: 4 },
                    'Jaringan Komputer': { hadir: 4, izin: 0, tanpa_ket: 0, total: 4 }
                }
            }
        };

        const result = await analyzeAttendanceWithGemini(mockStudentData);
        assert.ok(result, 'Hasil tidak boleh null');
        assert.ok(result.analisis, 'Harus memiliki objek analisis');
        assert.ok(['TINGGI', 'SEDANG', 'RENDAH', 'AMAN'].includes(result.analisis.tingkat_risiko), 'Tingkat risiko harus valid');
        assert.ok(Array.isArray(result.analisis.pola_terdeteksi), 'pola_terdeteksi harus berupa array');
        assert.ok(result.analisis.pola_terdeteksi.length > 0, 'Harus terdeteksi minimal 1 pola');
        assert.ok(result.analisis.ringkasan_naratif.length > 30, 'Ringkasan naratif harus deskriptif');
        assert.ok(Array.isArray(result.analisis.rekomendasi_bk), 'Rekomendasi BK harus array');
        assert.ok(Array.isArray(result.analisis.rekomendasi_wali_kelas), 'Rekomendasi Wali Kelas harus array');
        assert.ok(typeof result.analisis.draft_pesan_ortu === 'string', 'Draft pesan ortu harus string');

        console.log('   -> Sumber analisis:', result.source);
        console.log('   -> Tingkat risiko:', result.analisis.tingkat_risiko);
        console.log('   -> Pola terdeteksi:', result.analisis.pola_terdeteksi);
        console.log('   -> Rekomendasi BK:', result.analisis.rekomendasi_bk[0]);
        console.log('   -> Rekomendasi Wali Kelas:', result.analisis.rekomendasi_wali_kelas[0]);
    });

    // =========================================================================
    // TEST 5: Pengujian Database Siswa Nyata
    // =========================================================================
    await testAsync('Pengujian Ekstraksi Data Siswa Nyata dari Database', async () => {
        const firstStudent = await Siswa.findOne();
        if (!firstStudent) {
            console.log('   [SKIP] Tidak ada data siswa di database');
            return;
        }

        const dataSiswa = await getStudentAttendanceData(firstStudent.id, 4);
        assert.ok(dataSiswa.siswa.nama, 'Nama siswa harus ada');
        assert.ok(dataSiswa.stats, 'Statistik harus ada');
        console.log(`   -> Data berhasil dimuat untuk: ${dataSiswa.siswa.nama} (Total sesi: ${dataSiswa.stats.total_sesi})`);
    });

    console.log(`\n========================================`);
    console.log(`HASIL AKHIR PENGUJIAN: ${passedTests}/${totalTests} PASS`);
    console.log(`========================================\n`);

    if (passedTests === totalTests) {
        process.exit(0);
    } else {
        process.exit(1);
    }
}

runTests().catch(err => {
    console.error('Fatal test error:', err);
    process.exit(1);
});
