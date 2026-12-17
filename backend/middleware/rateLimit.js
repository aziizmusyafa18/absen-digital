const { rateLimit } = require('express-rate-limit');

const createLimiter = (windowMs, limit, message) => rateLimit({
  windowMs,
  limit,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: message }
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

const uploadLimiter = createLimiter(
  15 * 60 * 1000,
  200,
  'Terlalu banyak permintaan upload/import. Silakan coba lagi nanti.'
);

module.exports = { apiLimiter, authLimiter, uploadLimiter };
