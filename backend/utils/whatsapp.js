const fs = require('fs');
const path = require('path');
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const { LogNotifikasi, Siswa } = require('../models');

// Delay helper
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Resolve Google Chrome executable path.
 * whatsapp-web.js uses puppeteer-core which does NOT bundle Chrome, so we must
 * point it at an installed Chrome/Chromium. Falls back gracefully when none is
 * found so the Express server still starts (WhatsApp simply becomes unavailable).
 */
function findChromeExecutable() {
  const envPath = process.env.WA_CHROME_PATH || process.env.PUPPETEER_EXECUTABLE_PATH;
  if (envPath) {
    try { if (fs.existsSync(envPath)) return envPath; } catch (e) { /* ignore */ }
  }

  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    `C:\\Users\\${process.env.USERNAME || ''}\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe`,
    'C:\\Program Files\\Chromium\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Chromium\\Application\\chrome.exe',
  ];

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch (e) { /* ignore */ }
  }
  return null;
}

// Headless by default; set WA_HEADLESS=false to open a real Chrome window
// (needed for first-time QR scan on Windows).
const headlessDefault = process.env.WA_HEADLESS !== 'false';

const chromePath = findChromeExecutable();

if (!chromePath) {
  console.warn('⚠️  Google Chrome executable not found. WhatsApp Gateway will be unavailable.');
  console.warn('     Install Chrome or set WA_CHROME_PATH to chrome.exe to enable WhatsApp.');
} else {
  console.log(`🌐 WhatsApp Gateway using Chrome: ${chromePath} (headless=${headlessDefault})`);
}

/**
 * Hapus session whatsapp-web.js yang rusak agar forced re-authenticate.
 */
function clearWaSession() {
  const sessionDir = path.join(__dirname, '..', '..', '.wwebjs_auth', 'session-absen-digital-wa');
  try {
    if (fs.existsSync(sessionDir)) {
      fs.rmSync(sessionDir, { recursive: true, force: true });
      console.log('🗑️  Session WhatsApp rusak dihapus, akan autentikasi ulang.');
    }
  } catch (e) {
    console.warn('⚠️  Gagal menghapus session WhatsApp:', e.message);
    sessionLocked = true;
  }
}

/**
 * Status WhatsApp (shared by all client instances).
 */
let isReady = false;
let waStatus = chromePath ? 'INITIALIZING' : 'UNAVAILABLE';
let waQrCode = null;
let waError = null;
let sessionLocked = false;

/**
 * Active WhatsApp client (may be replaced by headed fallback).
 * Using `let` so we can swap to a headed client if headless fails.
 */
let activeClient = null;

/**
 * Common Puppeteer launch args.
 */
function basePuppeteerArgs() {
  return [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--disable-web-security',
    '--disable-features=IsolateOrigins,site-per-process,site-isolation-trials,TranslateUI',
    '--disable-blink-features=AutomationControlled',
    '--no-first-run',
    '--no-zygote',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--window-size=1366,768',
    '--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  ];
}

/**
 * Attach shared event listeners to a WhatsApp client instance.
 */
function attachClientEvents(client) {
  client.on('qr', (qr) => {
    console.log('🔄 Memerlukan otentikasi WhatsApp. Silakan scan QR code di Dashboard Admin.');
    waStatus = 'QR_READY';
    waQrCode = qr;
    waError = null;
  });

  client.on('ready', () => {
    console.log('✅ WhatsApp Gateway berhasil terhubung dan siap.');
    isReady = true;
    waStatus = 'READY';
    waQrCode = null;
    waError = null;
  });

  client.on('authenticated', () => {
    console.log('✅ WhatsApp terotentikasi.');
    waStatus = 'AUTHENTICATED';
    waError = null;
  });

  client.on('auth_failure', (msg) => {
    console.error('❌ Gagal otentikasi WhatsApp:', msg);
    waStatus = 'AUTH_FAILURE';
    waError = msg;
  });

  client.on('disconnected', (reason) => {
    console.log('❌ WhatsApp Gateway terputus:', reason);
    isReady = false;
    waStatus = 'DISCONNECTED';
    waQrCode = null;
    waError = reason;
  });

  client.on('error', (err) => {
    console.error('❌ WhatsApp client error:', err && err.message ? err.message : err);
    waError = err && err.message ? err.message : String(err);
  });

  client.on('message_ack', async (msg, ack) => {
    /*
      ACK values:
      1: SENT
      2: RECEIVED / DELIVERED
      3: READ
    */
    try {
      const statusMap = {
        1: 'sent',
        2: 'delivered',
        3: 'read'
      };

      if (statusMap[ack]) {
        const targetPhone = msg.to.split('@')[0];
        const logEntry = await LogNotifikasi.findOne({
          where: {
            no_tujuan: targetPhone,
          },
          order: [['createdAt', 'DESC']]
        });

        if (logEntry) {
          await logEntry.update({ status: statusMap[ack] });
        }
      }
    } catch (err) {
      console.error('Error updating message ack status', err);
    }
  });
}

/**
 * Create a new WhatsApp Client instance with given headless mode.
 */
function createClient(headlessMode, clientId) {
  const c = new Client({
    authStrategy: new LocalAuth({ clientId }),
    puppeteer: {
      headless: headlessMode,
      executablePath: chromePath || undefined,
      args: basePuppeteerArgs(),
    },
  });
  attachClientEvents(c);
  return c;
}








/**
 * Inisialisasi WhatsApp dengan fallback:
 * 1. Coba headless dulu.
 * 2. Jika gagal karena window.Socket null (headless detection),
 *    hapus session dan coba headed mode (Chrome window terbuka untuk scan QR).
 */
async function initializeWhatsApp() {
  if (activeClient) return; // already initialized

  // Helper: tunggu hasil inisialisasi client (timeout 120 detik)
  const waitInit = (clientInstance, timeoutMs = 120000) => {
    return new Promise((resolve) => {
      let settled = false;
      const cleanup = () => {
        clearTimeout(timeout);
        clientInstance.removeListener('ready', onReady);
        clientInstance.removeListener('error', onError);
      };
      const finish = (val) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(val);
      };
      const timeout = setTimeout(() => finish('timeout'), timeoutMs);
      const onReady = () => finish('ready');
      const onError = (err) => finish(err);

      clientInstance.once('ready', onReady);
      clientInstance.once('error', onError);

      clientInstance.initialize()
        .then(() => { /* wait for 'ready' event */ })
        .catch((err) => finish(err));
    });
  };

  // Mode 1: headless (default) — QR akan muncul langsung di UI, tidak ada window Chrome
  console.log('🚀 Memulai WhatsApp Gateway (mode headless)...');
  // Client ID tetap agar sesi WhatsApp tersimpan dan dipakai ulang setelah restart
  const headlessClientId = 'absen-digital-wa';
  activeClient = createClient(headlessDefault, headlessClientId);

  const headlessResult = await waitInit(activeClient);

  if (headlessResult === 'ready') {
    console.log('✅ WhatsApp Gateway siap (headless).');
    return;
  }

  // Timeout hanya berarti QR belum dipindai; biarkan client tetap hidup menunggu scan dari dashboard admin
  if (headlessResult === 'timeout') {
    console.log('ℹ️  Menunggu scan QR WhatsApp di dashboard admin (gateway tetap berjalan).');
    return;
  }

  const errMsg = headlessResult && headlessResult.message ? headlessResult.message : String(headlessResult);
  console.warn(`⚠️  Headless gagal: ${errMsg}`);

  // Mode 2: headed — hanya jika ada display (Windows / Linux desktop dengan DISPLAY)
  const canOpenHeaded = process.platform === 'win32' || Boolean(process.env.DISPLAY);
  if (headlessDefault && chromePath && canOpenHeaded) {
    console.log('🔄 Mencoba ulang dalam mode headed (Chrome window akan terbuka untuk scan QR)...');
    clearWaSession();

    const headedClientId = 'absen-digital-wa-headed-' + Date.now();
    console.log('🆔 Menggunakan client ID baru:', headedClientId);
    activeClient = createClient(false, headedClientId);

    const headedResult = await waitInit(activeClient);

    if (headedResult === 'ready') {
      console.log('✅ WhatsApp Gateway siap (headed).');
      return;
    }

    const headedErrMsg = headedResult && headedResult.message ? headedResult.message : String(headedResult);
    waStatus = 'INIT_FAILED';
    waError = headedErrMsg;
    console.error('❌ WhatsApp headed gagal diinisialisasi:', headedErrMsg);
    console.log('ℹ️  Server tetap berjalan; fitur WhatsApp tidak tersedia.');
  } else {
    waStatus = 'INIT_FAILED';
    waError = errMsg;
    console.error('❌ WhatsApp Gateway gagal diinisialisasi:', waError);
    console.log('ℹ️  Tips: jalankan dengan WA_HEADLESS=false untuk membuka Chrome window dan scan QR code.');
  }
}

initializeWhatsApp();

/**
 * Normalisasi nomor HP ke format internasional Indonesia (628xxxx) tanpa '+' atau spasi.
 */
function normalizePhoneNumber(rawPhone) {
    if (!rawPhone) return '';
    let digits = String(rawPhone).replace(/[^\d]/g, '');
    if (!digits) return '';
    if (digits.startsWith('0')) {
        digits = '62' + digits.slice(1);
    } else if (digits.startsWith('8')) {
        digits = '62' + digits;
    }
    if (digits.length < 10 || digits.length > 15) return '';
    return digits;
}

/**
 * Queue sistem sederhana untuk mengirim pesan
 */
const messageQueue = [];
let isProcessingQueue = false;

const processQueue = async () => {
    if (isProcessingQueue || messageQueue.length === 0) return;
    isProcessingQueue = true;

    while (messageQueue.length > 0) {
        const task = messageQueue.shift(); // Get the first task

        try {
            if (!isReady) {
                const fatalStatuses = ['UNAVAILABLE', 'INIT_FAILED', 'AUTH_FAILURE', 'DISCONNECTED'];
                if (fatalStatuses.includes(waStatus) || (task.waitRetries || 0) >= 10) {
                    console.warn(`⚠️  WA Gateway belum siap (${waStatus}). Pesan ke ${task.phone} dicatat sebagai gagal/tertunda.`);
                    try {
                        await LogNotifikasi.create({
                            pesan: task.message,
                            no_tujuan: task.phone,
                            siswa_id: task.siswaId,
                            status: 'failed',
                            keterangan: `WhatsApp Gateway belum terhubung (status: ${waStatus})`
                        });
                    } catch (dbErr) {}
                    continue;
                }

                task.waitRetries = (task.waitRetries || 0) + 1;
                console.log(`⏳ Menunggu WA Gateway siap (${task.waitRetries}/10) untuk mengirim pesan ke ${task.phone}...`);
                messageQueue.unshift(task);
                await delay(3000);
                continue;
            }

            const normalizedPhone = normalizePhoneNumber(task.phone);
            if (!normalizedPhone) {
                throw new Error(`Format nomor WhatsApp tidak valid: ${task.phone}`);
            }

            const formattedPhone = `${normalizedPhone}@c.us`;

            const logEntry = await LogNotifikasi.create({
                pesan: task.message,
                no_tujuan: normalizedPhone,
                siswa_id: task.siswaId,
                status: 'pending'
            });

            console.log(`📤 Mengirim pesan WA ke ${normalizedPhone} ...`);
            if (!activeClient) {
                throw new Error('WhatsApp client belum diinisialisasi');
            }
            await activeClient.sendMessage(formattedPhone, task.message);

            await logEntry.update({ status: 'sent', keterangan: 'Berhasil dikirim' });
            console.log(`✅ Pesan WA terkirim ke ${normalizedPhone}`);

        } catch (error) {
            console.error(`❌ Gagal mengirim pesan WA ke ${task.phone}:`, error);
            try {
                if (task.siswaId) {
                    await LogNotifikasi.create({
                        pesan: task.message,
                        no_tujuan: normalizePhoneNumber(task.phone) || String(task.phone),
                        siswa_id: task.siswaId,
                        status: 'failed',
                        keterangan: error.message
                    });
                }
            } catch (dbErr) {}
        }

        // Delay 1.5-2 seconds between messages to reduce WhatsApp spam block risk
        await delay(1500 + Math.random() * 500);
    }

    isProcessingQueue = false;
};

/**
 * Send WhatsApp Notification
 * @param {string} phone - Target phone number
 * @param {string} message - Message content
 * @param {number} siswaId - (Optional) Siswa ID for logging
 */
const sendWhatsAppMessage = (phone, message, siswaId = null) => {
    const normalized = normalizePhoneNumber(phone);
    if (!normalized) {
        return { queued: false, error: 'Nomor WhatsApp tidak valid', phone: null, wa_status: waStatus };
    }

    messageQueue.push({ phone: normalized, message, siswaId, waitRetries: 0 });
    processQueue().catch(console.error);
    return { queued: true, phone: normalized, wa_status: waStatus, ready: isReady };
};

const getWaStatus = () => {
    let safeError = null;
    if (waStatus === 'INIT_FAILED' || waStatus === 'AUTH_FAILURE' || waStatus === 'DISCONNECTED') {
        safeError = 'Gateway WhatsApp mengalami gangguan atau terputus.';
    } else if (waError) {
        safeError = 'Gateway WhatsApp mengalami gangguan.';
    }
    return { status: waStatus, qr: waQrCode, error: safeError, ready: isReady };
};

/**
 * Logout WhatsApp: hapus session dan matikan client.
 * Dipanggil dari UI Admin untuk memaksa scan ulang QR.
 */
async function logoutWa() {
  try {
    if (activeClient) {
      await activeClient.destroy();
      activeClient = null;
    }
  } catch (e) {
    console.warn('⚠️  Gagal destroy WhatsApp client:', e.message);
  }
  try {
    clearWaSession();
  } catch (e) {
    console.warn('⚠️  Gagal hapus session WhatsApp:', e.message);
  }
  isReady = false;
  waStatus = 'UNAVAILABLE';
  waQrCode = null;
  waError = null;
  sessionLocked = false;
  console.log('🔓 WhatsApp Gateway logout. Session dihapus.');
}

/**
 * Paksa inisialisasi ulang WhatsApp (refresh QR).
 */
async function refreshQr() {
  await logoutWa();
  await initializeWhatsApp();
}

module.exports = {
    client: activeClient,
    sendWhatsAppMessage,
    normalizePhoneNumber,
    getWaStatus,
    logoutWa,
    refreshQr
};
