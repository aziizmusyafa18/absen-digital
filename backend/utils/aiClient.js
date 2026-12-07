const { GoogleGenerativeAI } = require('@google/generative-ai');

const DEFAULT_MODELS = [
  'gemini-flash-lite-latest',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-1.5-flash',
];

let cachedGenAI = null;
let cachedApiKey = null;
let lastWorkingModel = null;
const failedModelCooldown = new Map(); // modelName -> timestamp until skip
const MODEL_COOLDOWN_MS = 3 * 60 * 1000; // 3 menit

/**
 * Simple in-memory TTL cache with bounded size.
 */
class TTLCache {
  constructor(maxEntries = 300) {
    this.maxEntries = maxEntries;
    this.store = new Map();
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key, value, ttlMs = 60000) {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) this.store.delete(oldestKey);
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
  }

  delete(key) {
    this.store.delete(key);
  }

  clearPrefix(prefix) {
    for (const key of this.store.keys()) {
      if (String(key).startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }
}

function getGenAIClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'dummy_key') {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi di file .env');
  }
  if (!cachedGenAI || cachedApiKey !== apiKey) {
    cachedGenAI = new GoogleGenerativeAI(apiKey);
    cachedApiKey = apiKey;
  }
  return cachedGenAI;
}

function buildModelCandidates() {
  const envModel = process.env.GEMINI_MODEL;
  const raw = [lastWorkingModel, envModel, ...DEFAULT_MODELS].filter(Boolean);
  const unique = [];
  for (const m of raw) {
    if (!unique.includes(m)) unique.push(m);
  }

  const now = Date.now();
  const available = unique.filter((m) => {
    const until = failedModelCooldown.get(m);
    return !until || now > until;
  });

  // Jika semua sedang cooldown, coba ulang seluruh kandidat unik
  return available.length > 0 ? available : unique;
}

function withTimeout(promise, timeoutMs, label) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${label} timeout setelah ${timeoutMs}ms`));
    }, timeoutMs);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

/**
 * Generate text from Gemini with sticky model selection, cooldown on errors, and timeout guard.
 * @param {string} prompt
 * @param {Object} [options]
 * @param {string} [options.systemInstruction]
 * @param {number} [options.timeoutMs=10000]
 * @param {number} [options.maxOutputTokens]
 * @param {number} [options.temperature]
 * @param {string} [options.tag='AI']
 * @returns {Promise<{ text: string, model: string }>}
 */
async function generateGeminiText(prompt, options = {}) {
  const {
    systemInstruction,
    timeoutMs = 10000,
    maxOutputTokens,
    temperature,
    tag = 'AI',
  } = options;

  const genAI = getGenAIClient();
  const candidates = buildModelCandidates();
  let lastError = null;

  for (const modelName of candidates) {
    try {
      const modelConfig = { model: modelName };
      if (systemInstruction) {
        modelConfig.systemInstruction = systemInstruction;
      }
      if (maxOutputTokens !== undefined || temperature !== undefined) {
        modelConfig.generationConfig = {};
        if (maxOutputTokens !== undefined) modelConfig.generationConfig.maxOutputTokens = maxOutputTokens;
        if (temperature !== undefined) modelConfig.generationConfig.temperature = temperature;
      }

      const model = genAI.getGenerativeModel(modelConfig);
      const result = await withTimeout(
        model.generateContent(prompt),
        timeoutMs,
        `[${tag}] ${modelName}`
      );
      const text = result.response.text().trim();
      if (!text) {
        throw new Error('Respons Gemini kosong');
      }
      lastWorkingModel = modelName;
      failedModelCooldown.delete(modelName);
      return { text, model: modelName };
    } catch (err) {
      lastError = err;
      const msg = err && err.message ? err.message : String(err);
      // Cooldown model jika error 404/not found/network/quota agar request berikutnya langsung pakai model sehat
      const cooldownMs = /404|not found|unsupported/i.test(msg)
        ? 15 * 60 * 1000
        : MODEL_COOLDOWN_MS;
      failedModelCooldown.set(modelName, Date.now() + cooldownMs);
      console.warn(`[${tag}] Model ${modelName} gagal: ${msg}`);
    }
  }

  throw lastError || new Error('Semua model Gemini gagal merespons');
}

/**
 * Run async worker over items with bounded concurrency.
 */
async function mapWithConcurrency(items, concurrency, worker) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const limit = Math.max(1, Math.min(concurrency || 3, items.length));
  const results = new Array(items.length);
  let cursor = 0;

  async function runNext() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  }

  await Promise.all(Array.from({ length: limit }, runNext));
  return results;
}

module.exports = {
  TTLCache,
  getGenAIClient,
  generateGeminiText,
  mapWithConcurrency,
  withTimeout,
};
