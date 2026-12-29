const { rateLimit } = require('express-rate-limit');

const createLimiter = (windowMs, limit, message, options = {}) => rateLimit({
  windowMs,
  limit,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: message },
  ...options
});

const apiLimiter = createLimiter(
  15 * 60 * 1000,
  600,
  'Terlalu banyak permintaan. Silakan coba lagi nanti.'
);

const authLimiter = createLimiter(
  15 * 60 * 1000,
  50,
  'Terlalu banyak percobaan autentikasi. Silakan coba lagi nanti.'
);

const loginLimiter = createLimiter(
  15 * 60 * 1000,
  10,
  'Terlalu banyak percobaan login. Silakan coba lagi nanti.',
  { skipSuccessfulRequests: true }
);

const uploadLimiter = createLimiter(
  15 * 60 * 1000,
  200,
  'Terlalu banyak permintaan upload/import. Silakan coba lagi nanti.'
);

// Pencarian NIS publik: hanya kegagalan (NIS tidak ditemukan) yang dihitung,
// sehingga orang tua yang mengetik ulang NIS tetap nyaman tetapi enumerasi NIS dibatasi.
const publicSearchLimiter = createLimiter(
  15 * 60 * 1000,
  30,
  'Terlalu banyak percobaan pencarian. Silakan coba lagi nanti.',
  { skipSuccessfulRequests: true }
);

const publicChatbotLimiter = createLimiter(
  15 * 60 * 1000,
  60,
  'Terlalu banyak pertanyaan ke asisten AI. Silakan coba lagi nanti.',
  { skip: (req) => Boolean(req.user) }
);

module.exports = {
  apiLimiter,
  authLimiter,
  loginLimiter,
  uploadLimiter,
  publicSearchLimiter,
  publicChatbotLimiter
};
