function getAllowedOrigins() {
  return String(process.env.CORS_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function normalizeOrigin(origin) {
  if (typeof origin !== 'string') return '';
  const trimmed = origin.trim();
  if (!trimmed || trimmed === 'null') return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.origin;
  } catch (error) {
    return '';
  }
}

function isSameOrigin(origin, req) {
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;
  try {
    const parsed = new URL(normalized);
    const host = req.headers.host;
    return Boolean(host) && parsed.host === host;
  } catch (error) {
    return false;
  }
}

function isOriginAllowed(origin, req) {
  if (!origin) return true;
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;

  const allowedOrigins = getAllowedOrigins().map(normalizeOrigin).filter(Boolean);
  if (allowedOrigins.includes(normalized)) return true;
  if (req && isSameOrigin(normalized, req)) return true;
  return false;
}

function corsMiddleware(req, res, next) {
  const origin = req.headers.origin;
  if (origin) {
    if (!isOriginAllowed(origin, req)) {
      return res.status(403).json({ error: 'Origin tidak diizinkan' });
    }
    res.setHeader('Access-Control-Allow-Origin', normalizeOrigin(origin));
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Max-Age', '600');
  }

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  return next();
}

module.exports = {
  getAllowedOrigins,
  normalizeOrigin,
  isOriginAllowed,
  corsMiddleware
};
