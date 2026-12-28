const jwt = require('jsonwebtoken');
require('dotenv').config();
const { Siswa, Kelas } = require('./backend/models');

async function testEndpoints() {
    console.log('🧪 Menguji Endpoint API Deteksi Pola Presensi...\n');

    const baseUrl = process.env.TEST_API_BASE_URL;
    if (!baseUrl) {
        console.error('TEST_API_BASE_URL wajib diatur di environment (gunakan URL HTTPS).');
        process.exit(1);
    }

    if (!process.env.JWT_SECRET) {
        throw new Error('JWT_SECRET wajib diatur di environment untuk menjalankan test');
    }

    const token = jwt.sign(
        { id: 1, role: 'admin', nama: 'Administrator' },
        process.env.JWT_SECRET,
        { expiresIn: '1h' }
    );

    const firstStudent = await Siswa.findOne();
    const firstClass = await Kelas.findOne();

    if (!firstStudent || !firstClass) {
        console.error('Data kelas atau siswa tidak ada untuk pengujian');
        process.exit(1);
    }

    async function parseResponse(res) {
        const text = await res.text();
        try {
            return { status: res.status, data: JSON.parse(text) };
        } catch (e) {
            return { status: res.status, data: text };
        }
    }

    async function getJson(path) {
        const res = await fetch(`${baseUrl}${path}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        return parseResponse(res);
    }

    async function postJson(path, payload) {
        const res = await fetch(`${baseUrl}${path}`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });
        return parseResponse(res);
    }

    try {
        console.log(`1. Testing GET /api/rekap/pola-absen/analisis-siswa/${firstStudent.id}?weeks=4 ...`);
        const resSiswa = await getJson(`/api/rekap/pola-absen/analisis-siswa/${firstStudent.id}?weeks=4`);
        if (resSiswa.status === 200 && resSiswa.data.success) {
            console.log('✅ Berhasil mengambil analisis siswa:');
            console.log('   - Siswa:', resSiswa.data.data.siswa.nama);
            console.log('   - Risiko:', resSiswa.data.data.analisis.tingkat_risiko);
            console.log('   - Pola:', resSiswa.data.data.analisis.pola_terdeteksi);
        } else {
            throw new Error(`Gagal (Status: ${resSiswa.status}): ${JSON.stringify(resSiswa.data)}`);
        }

        console.log(`\n2. Testing GET /api/rekap/pola-absen/analisis-kelas/${firstClass.id}?weeks=4 ...`);
        const resKelas = await getJson(`/api/rekap/pola-absen/analisis-kelas/${firstClass.id}?weeks=4`);
        if (resKelas.status === 200 && resKelas.data.success) {
            console.log('✅ Berhasil mengambil analisis kelas:');
            console.log('   - Kelas:', resKelas.data.data.kelas.nama);
            console.log('   - Total Siswa:', resKelas.data.data.ringkasan.total_siswa);
            console.log('   - Berisiko Tinggi:', resKelas.data.data.ringkasan.total_berisiko_tinggi);
            console.log('   - Berisiko Sedang:', resKelas.data.data.ringkasan.total_berisiko_sedang);
        } else {
            throw new Error(`Gagal (Status: ${resKelas.status}): ${JSON.stringify(resKelas.data)}`);
        }

        console.log(`\n3. Testing POST /api/rekap/pola-absen/kirim-wa ...`);
        const resWa = await postJson('/api/rekap/pola-absen/kirim-wa', {
            siswa_id: firstStudent.id,
            no_hp_ortu: '081234567890',
            pesan: 'Pesan uji coba peringatan dini AI untuk orang tua siswa.'
        });
        if (resWa.status === 200 && resWa.data.success) {
            console.log('✅ Berhasil kirim pesan WA ke antrean:');
            console.log('   - Pesan:', resWa.data.message);
        } else {
            throw new Error(`Gagal kirim WA (Status: ${resWa.status}): ${JSON.stringify(resWa.data)}`);
        }

        console.log('\n🎉 Seluruh Pengujian Endpoint Berhasil!\n');
        process.exit(0);
    } catch (err) {
        console.error('❌ Gagal pengujian:', err.message);
        process.exit(1);
    }
}

testEndpoints();
