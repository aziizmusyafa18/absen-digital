// =====================================================
// Test API untuk debug Master Data
// =====================================================

const API_BASE = process.env.TEST_API_BASE_URL;

console.log('🧪 Testing API Endpoints...\n');

if (!API_BASE) {
    console.error('TEST_API_BASE_URL wajib diatur di environment (contoh: https://domain-anda/api).');
    process.exit(1);
}

// Test health check
async function testHealth() {
    try {
        const res = await fetch(`${API_BASE}/health`);
        const data = await res.text();
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${data}`);
        console.log('✅ Health Check:', data);
    } catch (err) {
        console.log('❌ Health Check Failed:', err.message);
        console.log('   Make sure server is running: npm run dev\n');
        throw err;
    }
}

// Test endpoints
async function testEndpoints() {
    try {
        await testHealth();
        console.log('\n📡 API Endpoints yang bisa ditest:');
        console.log(`   GET  ${API_BASE}/master-data/kelas/all`);
        console.log(`   GET  ${API_BASE}/master-data/guru/all`);
        console.log(`   GET  ${API_BASE}/master-data/siswa/all`);
        console.log('\n💡 Login menggunakan kredensial admin yang sudah dikonfigurasi di server.');
        console.log('\n🔧 Steps untuk test:');
        console.log('   1. npm run dev');
        console.log('   2. npm run seed');
        console.log('   3. Buka aplikasi di browser');
        console.log('   4. Login sebagai admin');
        console.log('   5. Klik "Master Data"');
        console.log('   6. Cek console browser (F12) untuk debug info\n');
    } catch (error) {
        console.log('\n❌ Cannot test endpoints. Please start the server first.');
        process.exit(1);
    }
}

testEndpoints();
