const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const ApiError = require('../utils/ApiError');

const uploadDir = process.env.VERCEL
  ? '/tmp/va-uploads'
  : path.resolve(__dirname, '../uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'video/mp4',
  'video/webm',
  'text/plain',
  'text/csv',
  'application/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const ALLOWED_EXT_BY_MIME = {
  'image/jpeg': new Set(['.jpg', '.jpeg']),
  'image/png': new Set(['.png']),
  'image/webp': new Set(['.webp']),
  'image/gif': new Set(['.gif']),
  'application/pdf': new Set(['.pdf']),
  'video/mp4': new Set(['.mp4']),
  'video/webm': new Set(['.webm']),
  'text/plain': new Set(['.txt']),
  'text/csv': new Set(['.csv']),
  'application/csv': new Set(['.csv']),
  'application/msword': new Set(['.doc']),
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': new Set(['.docx']),
};

function matchesMagicBytes(filePath, mimeType) {
  let fd;
  try {
    const buf = Buffer.alloc(16);
    fd = fs.openSync(filePath, 'r');
    const bytesRead = fs.readSync(fd, buf, 0, 16, 0);
    if (bytesRead === 0) return false;

    if (mimeType === 'image/jpeg') {
      return bytesRead >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (mimeType === 'image/png') {
      return (
        bytesRead >= 8 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47 &&
        buf[4] === 0x0d &&
        buf[5] === 0x0a &&
        buf[6] === 0x1a &&
        buf[7] === 0x0a
      );
    }
    if (mimeType === 'image/gif') {
      return buf.slice(0, 4).toString('ascii') === 'GIF8';
    }
    if (mimeType === 'image/webp') {
      return (
        bytesRead >= 12 &&
        buf.slice(0, 4).toString('ascii') === 'RIFF' &&
        buf.slice(8, 12).toString('ascii') === 'WEBP'
      );
    }
    if (mimeType === 'application/pdf') {
      return buf.slice(0, 5).toString('ascii') === '%PDF-';
    }
    if (mimeType === 'video/mp4') {
      return bytesRead >= 8 && buf.slice(4, 8).toString('ascii') === 'ftyp';
    }
    if (mimeType === 'video/webm') {
      return bytesRead >= 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
    }
    if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      return bytesRead >= 2 && buf[0] === 0x50 && buf[1] === 0x4b;
    }
    if (mimeType === 'application/msword') {
      return (
        bytesRead >= 4 &&
        buf[0] === 0xd0 &&
        buf[1] === 0xcf &&
        buf[2] === 0x11 &&
        buf[3] === 0xe0
      );
    }
    if (mimeType === 'text/plain' || mimeType === 'text/csv' || mimeType === 'application/csv') {
      return !buf.slice(0, bytesRead).includes(0x00);
    }
    return false;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

function validateAndCleanUploadedFiles(req) {
  const files = [];
  if (req.file) files.push(req.file);
  if (Array.isArray(req.files)) files.push(...req.files);
  else if (req.files && typeof req.files === 'object') {
    for (const arr of Object.values(req.files)) {
      if (Array.isArray(arr)) files.push(...arr);
    }
  }

  for (const file of files) {
    if (!matchesMagicBytes(file.path, file.mimetype)) {
      for (const f of files) {
        if (f?.path && fs.existsSync(f.path)) {
          try {
            fs.unlinkSync(f.path);
          } catch {
            // ignore
          }
        }
      }
      throw new ApiError(400, 'Uploaded file content does not match its declared file type.');
    }
  }
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '');
    const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    cb(null, unique);
  },
});

const fileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const allowedExts = ALLOWED_EXT_BY_MIME[file.mimetype];
  if (ALLOWED_MIME_TYPES.has(file.mimetype) && allowedExts && allowedExts.has(ext)) {
    cb(null, true);
  } else {
    cb(new ApiError(400, 'Unsupported or mismatched file type/extension.'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB max
    files: 5,
  },
});

module.exports = upload;
module.exports.validateAndCleanUploadedFiles = validateAndCleanUploadedFiles;
module.exports.matchesMagicBytes = matchesMagicBytes;
