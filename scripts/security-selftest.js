const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');

function walk(dir, result = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, result);
    else if (entry.isFile() && entry.name.endsWith('.js')) result.push(full);
  }
  return result;
}

function checkSyntax(file) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
}

function checkHtmlInlineScripts(file) {
  const html = fs.readFileSync(file, 'utf8');
  const scriptRegex = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi;
  let match;
  let index = 0;
  while ((match = scriptRegex.exec(html)) !== null) {
    const attrs = match[1] || '';
    const code = match[2];
    index += 1;
    if (/\bsrc\s*=/i.test(attrs)) continue;
    if (/\btype\s*=\s*["'](?!text\/javascript|application\/javascript)/i.test(attrs)) continue;
    if (!code.trim()) continue;
    try {
      new vm.Script(code, { filename: `${file}#inline-${index}` });
    } catch (error) {
      throw new Error(`Syntax error in ${file} inline script #${index}: ${error.message}`);
    }
  }
}

async function run() {
  process.env.JWT_SECRET = 'test-secret-'.padEnd(64, 'x');
  process.env.CORS_ORIGINS = 'https://allowed.example';
  process.env.NODE_ENV = 'test';

  const authTokens = require('../backend/utils/authTokens');
  const cors = require('../backend/config/cors');

  const authToken = require('jsonwebtoken').sign(
    { id: 7, role: 'admin', nama: 'Admin' },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
  const decodedAuth = authTokens.verifyAuthToken(authToken);
  assert.strictEqual(decodedAuth.id, 7);
  assert.strictEqual(decodedAuth.role, 'admin');

  const studentToken = authTokens.signPublicStudentToken({ id: 12, nis: '2021001' });
  const decodedStudent = authTokens.verifyPublicStudentToken(studentToken);
  assert.strictEqual(decodedStudent.siswa_id, 12);
  assert.strictEqual(decodedStudent.nis, '2021001');

  assert.throws(() => authTokens.verifyAuthToken(studentToken), /invalid/i);
  assert.throws(() => authTokens.verifyPublicStudentToken(authToken), /invalid|jwt/i);

  const cookies = authTokens.parseCookies('foo=bar; adinda_session=abc%3Ddef; quoted="hello"');
  assert.strictEqual(cookies.foo, 'bar');
  assert.strictEqual(cookies.adinda_session, 'abc=def');
  assert.strictEqual(cookies.quoted, 'hello');

  assert.strictEqual(
    authTokens.getAuthTokenFromRequest({ headers: { cookie: `adinda_session=${authToken}` } }),
    authToken
  );
  assert.strictEqual(
    authTokens.getAuthTokenFromRequest({ headers: { cookie: `adinda_session=${authToken}`, authorization: 'Bearer bearer-token' } }),
    'bearer-token'
  );
  assert.strictEqual(authTokens.getAuthTokenFromRequest({ headers: { cookie: 'adinda_session=null' } }), null);

  const savedSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = '<ganti_dengan_string_acak_minimal_32_karakter>';
  assert.throws(() => authTokens.getJwtSecret(), /JWT_SECRET/);
  process.env.JWT_SECRET = savedSecret;

  assert.strictEqual(cors.isOriginAllowed('https://allowed.example', { headers: { host: 'app.local' } }), true);
  assert.strictEqual(cors.isOriginAllowed('https://app.local', { headers: { host: 'app.local' } }), true);
  assert.strictEqual(cors.isOriginAllowed('https://evil.example', { headers: { host: 'app.local' } }), false);

  const headers = {};
  let nextCalled = false;
  const res = {
    statusCode: 200,
    setHeader: (key, value) => { headers[key] = value; },
    status: (code) => { res.statusCode = code; return res; },
    json: () => res,
    sendStatus: (code) => { res.statusCode = code; return res; }
  };

  cors.corsMiddleware({ method: 'GET', headers: { origin: 'https://evil.example', host: 'app.local' } }, res, () => { nextCalled = true; });
  assert.strictEqual(res.statusCode, 403);
  assert.strictEqual(nextCalled, false);

  const okRes = { ...res, statusCode: 200 };
  cors.corsMiddleware({ method: 'GET', headers: { origin: 'https://app.local', host: 'app.local' } }, okRes, () => { nextCalled = true; });
  assert.strictEqual(nextCalled, true);
  assert.strictEqual(headers['Access-Control-Allow-Origin'], 'https://app.local');

  const jsFiles = [...walk(path.join(ROOT, 'backend')), ...walk(path.join(ROOT, 'frontend', 'public', 'js')), ...walk(path.join(ROOT, 'scripts'))]
    .filter((file) => !file.endsWith(path.join('frontend', 'public', 'js', 'purify.min.js')));
  jsFiles.forEach(checkSyntax);

  const htmlFiles = fs.readdirSync(path.join(ROOT, 'frontend', 'public'))
    .filter((name) => name.endsWith('.html'))
    .map((name) => path.join(ROOT, 'frontend', 'public', name));
  htmlFiles.forEach(checkHtmlInlineScripts);

  console.log(`OK: ${jsFiles.length} file JS dan ${htmlFiles.length} halaman HTML lolos pemeriksaan sintaks; uji token & CORS lulus.`);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
