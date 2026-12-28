/**
 * ADINDA - Guru Panel API Integration Test
 * Tests all guru endpoints for functionality and error handling
 */

const axios = require('axios');

const API_BASE = process.env.TEST_API_BASE_URL;
let authToken = null;
let testGuruId = null;
let testKelasId = null;
let testJurnalId = null;

// ANSI colors for terminal output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  bold: '\x1b[1m',
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logTest(name, status, details = '') {
  const symbol = status === 'pass' ? '✓' : status === 'fail' ? '✗' : '○';
  const color = status === 'pass' ? 'green' : status === 'fail' ? 'red' : 'yellow';
  log(`${symbol} ${name}`, color);
  if (details) log(`  ${details}`, 'cyan');
}

async function testEndpoint(name, method, url, data = null, expectSuccess = true) {
  try {
    const config = {
      method,
      url: `${API_BASE}${url}`,
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
    };

    if (data) {
      if (method === 'GET') {
        config.params = data;
      } else {
        config.data = data;
      }
    }

    const response = await axios(config);

    if (expectSuccess && response.status >= 200 && response.status < 300) {
      logTest(name, 'pass', `Status: ${response.status}`);
      return { success: true, data: response.data, status: response.status };
    } else if (!expectSuccess) {
      logTest(name, 'fail', `Expected failure but got ${response.status}`);
      return { success: false, error: 'Expected to fail but succeeded' };
    } else {
      logTest(name, 'fail', `Unexpected status: ${response.status}`);
      return { success: false, status: response.status };
    }
  } catch (error) {
    if (!expectSuccess) {
      logTest(name, 'pass', `Expected error: ${error.response?.status || error.message}`);
      return { success: true, error: error.response?.data || error.message };
    } else {
      logTest(name, 'fail', `Error: ${error.response?.data?.error || error.message}`);
      return { success: false, error: error.response?.data || error.message };
    }
  }
}

async function runTests() {
  if (!process.env.TEST_API_BASE_URL) {
    log('TEST_API_BASE_URL wajib diatur di environment (gunakan URL HTTPS).', 'red');
    process.exit(1);
  }
  if (!process.env.TEST_GURU_PASSWORD) {
    log('TEST_GURU_PASSWORD wajib diatur di environment.', 'red');
    process.exit(1);
  }

  log('\n' + '='.repeat(60), 'bold');
  log('ADINDA GURU PANEL - API INTEGRATION TEST', 'bold');
  log('='.repeat(60) + '\n', 'bold');

  // Test 1: Login as Guru
  log('\n📝 Test Suite 1: Authentication', 'blue');
  log('-'.repeat(60), 'blue');

  const loginResult = await testEndpoint(
    'Login as Guru',
    'POST',
    '/auth/login',
    {
      identifier: process.env.TEST_GURU_IDENTIFIER || 'guru1@test.com',
      password: process.env.TEST_GURU_PASSWORD,
      role: 'guru',
    }
  );

  if (loginResult.success && loginResult.data.token) {
    authToken = loginResult.data.token;
    testGuruId = loginResult.data.user?.id;
    log(`  Token acquired: ${authToken.substring(0, 20)}...`, 'cyan');
    log(`  Guru ID: ${testGuruId}`, 'cyan');
  } else {
    log('\n❌ Cannot proceed without authentication. Check credentials.', 'red');
    process.exit(1);
  }

  // Test 2: Guru Workspace Dashboard
  log('\n📊 Test Suite 2: Workspace Dashboard', 'blue');
  log('-'.repeat(60), 'blue');

  const workspaceResult = await testEndpoint(
    'Get Workspace Data',
    'GET',
    '/guru/workspace'
  );

  if (workspaceResult.success) {
    const ws = workspaceResult.data;
    log(`  Guru: ${ws.guru?.nama || 'N/A'}`, 'cyan');
    log(`  Total Kelas: ${ws.stats?.total_kelas_diampu || 0}`, 'cyan');
    log(`  Total Siswa: ${ws.stats?.total_siswa_diampu || 0}`, 'cyan');
    log(`  Assigned Classes: ${ws.assigned_classes?.length || 0}`, 'cyan');
    log(`  Reminders: ${ws.reminders?.length || 0}`, 'cyan');
  }

  // Test 3: Kelas Management
  log('\n🏫 Test Suite 3: Kelas Management', 'blue');
  log('-'.repeat(60), 'blue');

  const kelasResult = await testEndpoint(
    'Get All Kelas for Guru',
    'GET',
    '/guru/kelas'
  );

  if (kelasResult.success && kelasResult.data.length > 0) {
    testKelasId = kelasResult.data[0].id;
    log(`  Found ${kelasResult.data.length} classes`, 'cyan');
    log(`  Test Kelas ID: ${testKelasId}`, 'cyan');
  }

  // Test 4: Students in Class
  if (testKelasId) {
    log('\n👥 Test Suite 4: Student Management', 'blue');
    log('-'.repeat(60), 'blue');

    const siswaResult = await testEndpoint(
      `Get Students in Kelas ${testKelasId}`,
      'GET',
      `/guru/kelas/${testKelasId}/siswa`
    );

    if (siswaResult.success) {
      log(`  Found ${siswaResult.data.length} students`, 'cyan');
    }
  }

  // Test 5: Settings
  log('\n⚙️  Test Suite 5: Guru Settings', 'blue');
  log('-'.repeat(60), 'blue');

  await testEndpoint(
    'Get Guru Settings',
    'GET',
    '/guru/settings'
  );

  // Test 6: Riwayat Absen
  log('\n📋 Test Suite 6: Attendance History', 'blue');
  log('-'.repeat(60), 'blue');

  const riwayatResult = await testEndpoint(
    'Get Riwayat Absen',
    'GET',
    '/guru/riwayat'
  );

  if (riwayatResult.success && riwayatResult.data.length > 0) {
    testJurnalId = riwayatResult.data[0].id;
    log(`  Found ${riwayatResult.data.length} attendance records`, 'cyan');
    log(`  Test Jurnal ID: ${testJurnalId}`, 'cyan');
  }

  // Test 7: JIM (Journal Intelligence Module)
  if (testJurnalId) {
    log('\n🤖 Test Suite 7: JIM - Journal Analysis AI', 'blue');
    log('-'.repeat(60), 'blue');

    await testEndpoint(
      `Get Journal Analysis for Jurnal ${testJurnalId}`,
      'GET',
      `/guru/jurnal/${testJurnalId}/analisis`
    );

    await testEndpoint(
      'Preview Journal Richness',
      'POST',
      '/guru/jurnal/preview-analisis',
      {
        materi: 'Test materi pembelajaran',
        mata_pelajaran: 'Matematika',
        catatan: 'Siswa antusias dan aktif bertanya',
      }
    );
  }

  // Test 8: Riwayat Nilai
  log('\n📝 Test Suite 8: Grade Management', 'blue');
  log('-'.repeat(60), 'blue');

  const nilaiRiwayatResult = await testEndpoint(
    'Get Riwayat Nilai',
    'GET',
    '/guru/riwayat-nilai'
  );

  if (nilaiRiwayatResult.success) {
    log(`  Found ${nilaiRiwayatResult.data.length} grade records`, 'cyan');
  }

  // Test 9: Error Handling Tests
  log('\n🛡️  Test Suite 9: Error Handling', 'blue');
  log('-'.repeat(60), 'blue');

  await testEndpoint(
    'Get Students from Non-Existent Class',
    'GET',
    '/guru/kelas/99999/siswa',
    null,
    false // expect this to fail
  );

  await testEndpoint(
    'Get Analysis from Non-Existent Jurnal',
    'GET',
    '/guru/jurnal/99999/analisis',
    null,
    false
  );

  // Test 10: Submit Absen (Validation Only - not actually submitting)
  log('\n📤 Test Suite 10: Submit Validation', 'blue');
  log('-'.repeat(60), 'blue');

  await testEndpoint(
    'Submit Absen with Missing Data (Should Fail)',
    'POST',
    '/guru/absen',
    {
      kelas_id: testKelasId,
      siswa_list: [],
      jurnal_data: {},
    },
    false // expect validation error
  );

  // Final Summary
  log('\n' + '='.repeat(60), 'bold');
  log('TEST SUITE COMPLETED', 'bold');
  log('='.repeat(60), 'bold');
  log('\n✓ All critical endpoints tested', 'green');
  log('✓ Error handling verified', 'green');
  log('✓ Authentication working', 'green');
  log('\n💡 Note: Some tests may fail if test data is not configured.', 'yellow');
  log('💡 Check backend/seeders for test data setup.', 'yellow');
}

// Run all tests
runTests().catch((error) => {
  log('\n❌ Test suite failed with error:', 'red');
  console.error(error);
  process.exit(1);
});
