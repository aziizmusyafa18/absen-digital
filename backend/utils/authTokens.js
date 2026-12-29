const jwt = require('jsonwebtoken');

const AUTH_COOKIE_NAME = 'adinda_session';
const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const PUBLIC_STUDENT_TOKEN_TTL = '30m';
const PUBLIC_STUDENT_ISSUER = 'adinda-portal';

function getJwtSecret() {
  const secret = (process.env.JWT_SECRET || '').trim();
  const isPlaceholder = /[<>]/.test(secret) || /ganti_dengan|your-super-secret|change-this-in-production/i.test(secret);
  if (secret.length < 32 || isPlaceholder) {
    throw new Error('JWT_SECRET wajib diatur minimal 32 karakter acak di environment');
  }
  return secret;
}

function getPublicStudentSecret() {
  return getJwtSecret() + ':public-student';
}

function isSecureCookie() {
  if (process.env.COOKIE_SECURE === 'true') return true;
  if (process.env.COOKIE_SECURE === 'false') return false;
  return process.env.NODE_ENV === 'production';
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (typeof cookieHeader !== 'string' || cookieHeader.trim() === '') return cookies;

  cookieHeader.split(';').forEach((part) => {
    const index = part.indexOf('=');
    if (index <= 0) return;
    const name = part.slice(0, index).trim();
    if (!name) return;
    let value = part.slice(index + 1).trim();
    if (value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1);
    }
    try {
      value = decodeURIComponent(value);
    } catch (error) {
      return;
    }
    cookies[name] = value;
  });

  return cookies;
}

function getCookie(req, name) {
  return parseCookies(req.headers && req.headers.cookie)[name];
}

function getAuthTokenFromRequest(req) {
  const authHeader = req.headers && req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.trim() !== '') {
    const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    const headerToken = bearerMatch ? bearerMatch[1].trim() : authHeader.trim();
    if (headerToken && headerToken !== 'null' && headerToken !== 'undefined') {
      return headerToken;
    }
  }

  const cookieToken = getCookie(req, AUTH_COOKIE_NAME);
  if (cookieToken && cookieToken !== 'null' && cookieToken !== 'undefined') {
    return cookieToken;
  }

  return null;
}

function setAuthCookie(res, token) {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isSecureCookie(),
    sameSite: 'strict',
    maxAge: SESSION_MAX_AGE_MS,
    path: '/'
  });
}

function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: isSecureCookie(),
    sameSite: 'strict',
    path: '/'
  });
}

function verifyAuthToken(token) {
  const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
  if (!decoded || typeof decoded !== 'object' || !decoded.id || !decoded.role) {
    throw new jwt.JsonWebTokenError('Invalid auth token payload');
  }
  return decoded;
}

function signPublicStudentToken(siswa) {
  return jwt.sign(
    {
      scope: 'public_student',
      siswa_id: siswa.id,
      nis: siswa.nis
    },
    getPublicStudentSecret(),
    {
      expiresIn: PUBLIC_STUDENT_TOKEN_TTL,
      issuer: PUBLIC_STUDENT_ISSUER
    }
  );
}

function verifyPublicStudentToken(token) {
  if (typeof token !== 'string' || token.trim() === '') {
    throw new jwt.JsonWebTokenError('Missing student token');
  }
  const payload = jwt.verify(token, getPublicStudentSecret(), {
    algorithms: ['HS256'],
    issuer: PUBLIC_STUDENT_ISSUER
  });
  if (!payload || payload.scope !== 'public_student' || !payload.siswa_id) {
    throw new jwt.JsonWebTokenError('Invalid student token payload');
  }
  return payload;
}

module.exports = {
  AUTH_COOKIE_NAME,
  SESSION_MAX_AGE_MS,
  getJwtSecret,
  isSecureCookie,
  parseCookies,
  getCookie,
  getAuthTokenFromRequest,
  setAuthCookie,
  clearAuthCookie,
  verifyAuthToken,
  signPublicStudentToken,
  verifyPublicStudentToken
};
