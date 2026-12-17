const fs = require('fs');
const path = require('path');

const UPLOADS_ROOT = path.resolve(__dirname, '../uploads');
const ALLOWED_SUBDIRS = new Set(['', 'profiles']);
const IMPORT_FILE_PATTERN = /^import-[A-Za-z0-9.-]+\.(xlsx|xls|csv)$/i;

function getBaseDir(subdir = '') {
  if (!ALLOWED_SUBDIRS.has(subdir)) return null;
  return subdir ? path.resolve(UPLOADS_ROOT, subdir) : UPLOADS_ROOT;
}

/**
 * Resolve an uploaded file by matching its basename against the real directory
 * listing inside the allowed upload directory. The returned path is built from
 * trusted filesystem entries, never from the user-supplied path itself.
 */
function resolveExistingUpload(filePath, subdir = '', validator = null) {
  if (typeof filePath !== 'string' || filePath.trim() === '' || filePath.includes('\0')) {
    return null;
  }

  const baseDir = getBaseDir(subdir);
  if (!baseDir) return null;

  const requestedName = path.basename(filePath);
  if (!requestedName || requestedName === '.' || requestedName === '..') return null;
  if (validator && !validator(requestedName)) return null;

  let entries;
  try {
    entries = fs.readdirSync(baseDir);
  } catch (error) {
    return null;
  }

  if (!entries.includes(requestedName)) return null;

  const trustedName = entries[entries.indexOf(requestedName)];
  const resolved = path.join(baseDir, trustedName);

  try {
    const stat = fs.lstatSync(resolved);
    if (!stat.isFile() || stat.isSymbolicLink()) return null;
  } catch (error) {
    return null;
  }

  return resolved;
}

function resolveSafeUploadPath(filePath, subdir = '') {
  return resolveExistingUpload(filePath, subdir);
}

function isAllowedImportPath(filePath) {
  return resolveExistingUpload(filePath, '', (name) => IMPORT_FILE_PATTERN.test(name));
}

function safeUnlinkUpload(filePath, subdir = '') {
  const resolved = resolveExistingUpload(filePath, subdir);
  if (!resolved) {
    if (typeof filePath === 'string' && filePath !== '') {
      console.warn('Blocked unsafe file path operation:', path.basename(filePath));
    }
    return false;
  }

  try {
    fs.unlinkSync(resolved);
    return true;
  } catch (error) {
    console.warn('Failed to delete upload file:', error.message);
    return false;
  }
}

module.exports = {
  UPLOADS_ROOT,
  resolveSafeUploadPath,
  isAllowedImportPath,
  safeUnlinkUpload
};
