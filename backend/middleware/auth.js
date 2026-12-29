const { getAuthTokenFromRequest, verifyAuthToken } = require('../utils/authTokens');

const authMiddleware = (req, res, next) => {
  const token = getAuthTokenFromRequest(req);

  if (!token) {
    return res.status(401).json({
      error: 'Access denied. No token provided.',
      code: 'NO_TOKEN'
    });
  }

  try {
    req.user = verifyAuthToken(token);
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        error: 'Sesi login telah berakhir. Silakan login kembali.',
        code: 'TOKEN_EXPIRED'
      });
    }
    return res.status(401).json({
      error: 'Invalid token.',
      code: 'INVALID_TOKEN'
    });
  }
};

// Middleware untuk check role (admin only)
const adminOnly = (req, res, next) => {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Access denied. Admin only.' });
  }
  next();
};

// Middleware untuk check role (orang tua only)
const ortuOnly = (req, res, next) => {
  if (!req.user || (req.user.role !== 'ortu' && req.user.role !== 'orang_tua')) {
    return res.status(403).json({ error: 'Access denied. Orang tua only.' });
  }
  next();
};

// Middleware untuk staf sekolah (guru/admin)
const staffOnly = (req, res, next) => {
  if (!req.user || (req.user.role !== 'guru' && req.user.role !== 'admin')) {
    return res.status(403).json({ error: 'Access denied. Guru/Admin only.' });
  }
  next();
};

// Middleware opsional: token valid diisi ke req.user, tanpa token tetap lanjut (req.user = null)
const optionalAuth = (req, res, next) => {
  const token = getAuthTokenFromRequest(req);
  if (!token) {
    req.user = null;
    return next();
  }

  try {
    req.user = verifyAuthToken(token);
  } catch (error) {
    req.user = null;
  }
  next();
};

module.exports = { authMiddleware, adminOnly, optionalAuth, ortuOnly, staffOnly };
