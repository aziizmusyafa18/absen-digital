const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { Guru, OrangTua, Siswa } = require('../models');
const { authMiddleware } = require('../middleware/auth');
const { authLimiter, loginLimiter } = require('../middleware/rateLimit');
const { safeUnlinkUpload } = require('../utils/safeFile');
const {
  getJwtSecret,
  setAuthCookie,
  clearAuthCookie
} = require('../utils/authTokens');
const guruRoutes = require('./guru');
const router = express.Router();

router.use(authLimiter);

const dummyPasswordHash = bcrypt.hashSync('adinda-invalid-password-placeholder', 10);

const IMAGE_MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp'
};

// Configure multer for profile pictures
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../uploads/profiles');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = IMAGE_MIME_TO_EXT[file.mimetype] || '.jpg';
    cb(null, 'profile-' + uniqueSuffix + ext);
  }
});

const upload = multer({
  storage: storage,
  fileFilter: (req, file, cb) => {
    if (Object.prototype.hasOwnProperty.call(IMAGE_MIME_TO_EXT, file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Hanya file gambar (.jpg, .jpeg, .png, .webp) yang diizinkan'), false);
    }
  },
  limits: {
    fileSize: 2 * 1024 * 1024 // 2MB limit
  }
});

// Login untuk Guru/Admin
router.post('/login/guru', loginLimiter, async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
      return res.status(400).json({ error: 'Username dan password wajib diisi' });
    }

    const guru = await Guru.findOne({ where: { username: username.trim() } });
    const hashToCompare = guru && guru.password ? guru.password : dummyPasswordHash;
    const isMatch = await bcrypt.compare(password, hashToCompare);

    if (!guru || !isMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (!guru.role) {
      return res.status(403).json({ error: 'Akun tidak memiliki role yang valid' });
    }

    const token = jwt.sign(
      { id: guru.id, role: guru.role, nama: guru.nama },
      getJwtSecret(),
      { expiresIn: '24h' }
    );

    setAuthCookie(res, token);

    res.json({
      success: true,
      token,
      user: {
        id: guru.id,
        nama: guru.nama,
        role: guru.role,
        mapel: guru.mapel,
        nip: guru.nip,
        foto: guru.foto
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Terjadi kesalahan pada server' });
  }
});

// Logout: hapus cookie sesi httpOnly
router.post('/logout', (req, res) => {
  clearAuthCookie(res);
  res.json({ success: true });
});

// Update Profile
router.put('/profile', authMiddleware, upload.single('foto'), async (req, res) => {
  try {
    const userId = req.user.id;
    const role = req.user.role;

    let user;
    if (role === 'guru' || role === 'admin') {
      user = await Guru.findByPk(userId);
    } else if (role === 'orang_tua' || role === 'ortu') {
      user = await OrangTua.findByPk(userId);
    } else if (role === 'siswa') {
      user = await Siswa.findByPk(userId);
    }

    if (!user) {
      return res.status(404).json({ success: false, error: 'User tidak ditemukan' });
    }

    const updateData = {};
    if (req.body.nama) {
      const nama = String(req.body.nama).trim();
      if (!nama || nama.length > 120) {
        return res.status(400).json({ success: false, error: 'Nama tidak valid' });
      }
      updateData.nama = nama;
    }
    if (req.body.password) {
      if (String(req.body.password).length < 8) {
        return res.status(400).json({ success: false, error: 'Password minimal 8 karakter' });
      }
      updateData.password = await bcrypt.hash(String(req.body.password), 10);
    }

    if (req.file) {
      if (user.foto) {
        const oldPath = path.join(__dirname, '..', user.foto);
        safeUnlinkUpload(oldPath, 'profiles');
      }
      updateData.foto = 'uploads/profiles/' + req.file.filename;
    }

    await user.update(updateData);

    if (role === 'guru' || role === 'admin') {
      guruRoutes.invalidateGuruCaches(userId);
    }

    res.json({
      success: true,
      message: 'Profil berhasil diperbarui',
      user: {
        id: user.id,
        nama: user.nama,
        role: user.role,
        foto: user.foto
      }
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server' });
  }
});

// Get Profile Info
router.get('/profile', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const role = req.user.role;

    let user;
    if (role === 'guru' || role === 'admin') {
      user = await Guru.findByPk(userId, {
        attributes: { exclude: ['password'] }
      });
    } else if (role === 'orang_tua' || role === 'ortu') {
      user = await OrangTua.findByPk(userId, {
        attributes: { exclude: ['password'] }
      });
    } else if (role === 'siswa') {
      user = await Siswa.findByPk(userId, {
        attributes: { exclude: ['password'] }
      });
    }

    if (!user) {
      return res.status(404).json({ success: false, error: 'User tidak ditemukan' });
    }

    res.json({
      success: true,
      user
    });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server' });
  }
});

module.exports = router;
