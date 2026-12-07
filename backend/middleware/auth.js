const jwt = require('jsonwebtoken');

const authMiddleware = (req, res, next) => {
  // Support token from Authorization header OR query param (for file downloads)
  const authHeader = req.header('Authorization');
  let token = req.query.token;

  if (authHeader) {
    const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    token = bearerMatch ? bearerMatch[1].trim() : authHeader.trim();
  }

  if (!token || token === 'null' || token === 'undefined') {
    return res.status(401).json({
      error: 'Access denied. No token provided.',
      code: 'NO_TOKEN'
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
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
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Access denied. Admin only.' });
  }
  next();
};

module.exports = { authMiddleware, adminOnly };
