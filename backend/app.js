const express = require('express');
const path = require('path');
const zlib = require('zlib');
const { rateLimit } = require('express-rate-limit');
require('dotenv').config();
const { apiLimiter } = require('./middleware/rateLimit');
const { corsMiddleware } = require('./config/cors');

const app = express();
app.disable('x-powered-by');
app.set('json escape', true);

// Konfigurasi trust proxy eksplisit; default false agar X-Forwarded-For tidak bisa dipalsukan.
// Setel TRUST_PROXY=1 (jumlah hop) hanya jika aplikasi berada di balik reverse proxy tepercaya.
if (process.env.TRUST_PROXY !== undefined) {
  const raw = String(process.env.TRUST_PROXY).trim().toLowerCase();
  if (raw === 'true') app.set('trust proxy', true);
  else if (/^[1-9]\d*$/.test(raw)) app.set('trust proxy', Number(raw));
  else app.set('trust proxy', false);
} else {
  app.set('trust proxy', false);
}

// Security headers dasar
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=(self)');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  next();
});

// Gzip compression untuk respons JSON berukuran >= 1KB
app.use((req, res, next) => {
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (!/\bgzip\b/i.test(acceptEncoding)) return next();

  const origJson = res.json.bind(res);
  res.json = (body) => {
    try {
      const jsonStr = JSON.stringify(body);
      if (!jsonStr || jsonStr.length < 1024) {
        return origJson(body);
      }
      zlib.gzip(Buffer.from(jsonStr), (err, compressed) => {
        if (err || res.headersSent) {
          if (!res.headersSent) return origJson(body);
          return;
        }
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Length', compressed.length);
        res.end(compressed);
      });
      return res;
    } catch (e) {
      return origJson(body);
    }
  };
  next();
});

// Disable cache for HTML files to prevent login stuck issues
app.use((req, res, next) => {
  if (req.url.endsWith('.html') || req.url === '/') {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
  }
  next();
});

// Middleware
app.use(apiLimiter);
app.use(corsMiddleware);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Middleware untuk Socket.io
app.use((req, res, next) => {
  req.io = app.get('io');
  next();
});

// Serve static files from frontend (cache aset CSS/JS/img agar navigasi ulang lebih cepat)
app.use(express.static(path.join(__dirname, '../frontend/public'), {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    } else if (/\.(css|js|png|jpg|jpeg|webp|svg|woff2?)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'public, max-age=3600');
    }
  }
}));
// Hanya foto profil yang dilayani publik; file import/spreadsheet tidak boleh dapat diakses langsung
app.use('/uploads/profiles', express.static(path.join(__dirname, 'uploads/profiles'), { maxAge: '1h' }));

// Routes
const authRoutes = require('./routes/auth');
const guruRoutes = require('./routes/guru');
const adminRoutes = require('./routes/admin');
const adminCrudRoutes = require('./routes/adminCrud');
const importRoutes = require('./routes/import');
const rekapRoutes = require('./routes/rekap');
const publicSearchRoutes = require('./routes/publicSearch');
const chatbotRoutes = require('./routes/chatbot');
const orangTuaRoutes = require('./routes/orangTua');

app.use('/api/auth', authRoutes);
app.use('/api/guru', guruRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/master-data', adminCrudRoutes);
app.use('/api/import', importRoutes);
app.use('/api/rekap', rekapRoutes);
app.use('/api/public', publicSearchRoutes);
app.use('/api/chatbot', chatbotRoutes);
app.use('/api/ortu', orangTuaRoutes);

// Serve index.html for root
app.get('/', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: 'draft-8',
  legacyHeaders: false
}), (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/public/login.html'));
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'ADINDA Server is running' });
});

// Error handling middleware
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);

  if (err && err.name === 'MulterError') {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return res.status(status).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Ukuran file terlalu besar' : 'File upload tidak valid' });
  }

  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Format request tidak valid' });
  }

  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Ukuran request terlalu besar' });
  }

  if (err && String(err.message || '').startsWith('Hanya file')) {
    return res.status(400).json({ error: 'Jenis file tidak diizinkan' });
  }

  console.error(err && err.stack ? err.stack : err);
  res.status(500).json({ error: 'Something went wrong!' });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

module.exports = app;
