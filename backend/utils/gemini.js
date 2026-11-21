const { GoogleGenerativeAI } = require("@google/generative-ai");
const {
    getStudentAttendanceData,
    detectHeuristicPatterns,
    analyzeAttendanceWithGemini,
    analyzeClassAttendancePatterns
} = require('./attendancePatternAI');

async function generateGeminiContent(prompt) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'dummy_key') {
        throw new Error("GEMINI_API_KEY belum diset di file .env");
    }
    const genAI = new GoogleGenerativeAI(apiKey);
    const preferredModel = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const modelsToTry = [preferredModel, 'gemini-flash-lite-latest', 'gemini-3.5-flash', 'gemini-1.5-flash'].filter((v, i, a) => a.indexOf(v) === i);

    let lastError;
    for (const modelName of modelsToTry) {
        try {
            const model = genAI.getGenerativeModel({ model: modelName });
            const result = await model.generateContent(prompt);
            return result.response.text().trim();
        } catch (err) {
            console.warn(`[Gemini WA] Model ${modelName} gagal: ${err.message}. Mencoba model alternatif...`);
            lastError = err;
        }
    }
    throw lastError;
}

/**
 * Generate pesan peringatan AI untuk 3x Alpa berturut-turut yang diperkaya dengan AI-Driven Pattern Insight
 * @param {string} namaSiswa 
 * @param {string} mapel 
 * @param {number|null} siswaId - (Opsional) jika disertakan, sistem akan mengekstrak pola 4 minggu terakhir
 */
async function generateWarningTigaAlpa(namaSiswa, mapel, siswaId = null) {
    try {
        const jam = new Date().getHours();
        let waktu = 'Pagi';
        if (jam >= 11 && jam < 15) waktu = 'Siang';
        else if (jam >= 15 && jam < 18) waktu = 'Sore';
        else if (jam >= 18) waktu = 'Malam';

        let polaTeks = '';
        if (siswaId) {
            try {
                const histData = await getStudentAttendanceData(siswaId, 4);
                const heuristic = detectHeuristicPatterns(histData.stats);
                if (heuristic.patterns.length > 0) {
                    polaTeks = `\nTemuan Pola Tambahan (AI Insight):\n` +
                        heuristic.patterns.map(p => `- ${p.nama}: ${p.keterangan}`).join('\n');
                }
            } catch (histErr) {
                console.warn('[Gemini] Tidak dapat memuat riwayat 4 minggu:', histErr.message);
            }
        }

        const prompt = `Kamu adalah Asisten AI Bimbingan Konseling Sekolah (BK).
Tugasmu adalah membuat pesan WhatsApp peringatan yang sopan, profesional, solutif, namun tegas untuk orang tua siswa.
Data siswa:
- Nama: ${namaSiswa}
- Masalah Utama: Tidak hadir (Alpa) 3 kali berturut-turut pada mata pelajaran ${mapel}.${polaTeks ? `\n${polaTeks}` : ''}

Instruksi Khusus (SANGAT PENTING):
1. Waktu saat ini adalah ${waktu}. Awali pesan TEPAT dengan format kalimat ini (tanpa tanda kutip):
"Selamat ${waktu.toLowerCase()} Bapak/Ibu, saat ini sistem kami mendeteksi..."
2. Lanjutkan kalimat tersebut dengan menjelaskan masalah alpa berulang ini secara profesional.${polaTeks ? ' Singgung pula pola terdeteksi (seperti kecenderungan absen hari tertentu atau penurunan kehadiran) secara halus dan objektif.' : ''}
3. Sampaikan permohonan kerja sama orang tua untuk segera mengonfirmasi dan menjalin komunikasi dengan Guru BK atau Wali Kelas demi masa depan akademik siswa.
4. Jangan gunakan format markdown rumit selain format *tebal* atau _italic_ khas WhatsApp.`;

        const resultText = await generateGeminiContent(prompt);
        return resultText;
    } catch (error) {
        console.error("Gemini AI Error:", error.message);
        return `Selamat pagi/siang/malam Bapak/Ibu, saat ini sistem kami mendeteksi bahwa ananda *${namaSiswa}* telah tercatat *ALPA 3 KALI BERTURUT-TURUT* pada mata pelajaran *${mapel}*. Mohon kerja samanya untuk segera mengkonfirmasi ke pihak sekolah atau guru bimbingan konseling guna menindaklanjuti permasalahan ini.`;
    }
}

/**
 * Generate pesan peringatan untuk persentase kehadiran di bawah 75%
 */
async function generateWarningKehadiran(namaSiswa, persentase, bulan, tahun) {
    try {
        const jam = new Date().getHours();
        let waktu = 'Pagi';
        if (jam >= 11 && jam < 15) waktu = 'Siang';
        else if (jam >= 15 && jam < 18) waktu = 'Sore';
        else if (jam >= 18) waktu = 'Malam';

        const prompt = `Kamu adalah Asisten AI Akademik Sekolah.
Tugasmu adalah membuat pesan WhatsApp peringatan evaluasi bulanan yang empati namun menyoroti risiko akademis.
Data siswa:
- Nama: ${namaSiswa}
- Persentase Kehadiran: ${persentase}% (berada di bawah batas minimal 75%)
- Periode: Bulan ${bulan} Tahun ${tahun}

Instruksi Khusus (SANGAT PENTING):
1. Waktu saat ini adalah ${waktu}. Awali pesan TEPAT dengan format kalimat ini (tanpa tanda kutip):
"Selamat ${waktu.toLowerCase()} Bapak/Ibu, saat ini sistem kami mendeteksi..."
2. Lanjutkan kalimat tersebut dengan menjelaskan bahwa persentase kehadiran ananda berada di bawah standar kelulusan.
3. Sebutkan dengan jelas bahwa AI sekolah memprediksi siswa ini pada indikator berisiko "Terancam Tidak Lulus / Tidak Naik Kelas" jika tren kehadiran tidak membaik.
4. Ajak orang tua bekerja sama. Buat natural layaknya chat WA, bisa pakai emoji peringatan.`;
        
        const resultText = await generateGeminiContent(prompt);
        return resultText;
    } catch (error) {
        console.error("Gemini AI Error:", error.message);
        return `Selamat pagi/siang/malam Bapak/Ibu, saat ini sistem kami mendeteksi bahwa berdasarkan hasil rekapitulasi presensi otomatis bulan ${bulan}/${tahun}, persentase kehadiran ananda *${namaSiswa}* adalah *${persentase}%*. Angka ini berada DI BAWAH ambang batas kelulusan minimal (75%). Indikator: TERANCAM TIDAK LULUS / TIDAK NAIK KELAS. Mohon segera menghubungi pihak sekolah demi perbaikan kehadiran ananda ke depannya. Terima kasih.`;
    }
}

module.exports = {
    generateGeminiContent,
    generateWarningTigaAlpa,
    generateWarningKehadiran,
    getStudentAttendanceData,
    detectHeuristicPatterns,
    analyzeAttendanceWithGemini,
    analyzeClassAttendancePatterns
};
