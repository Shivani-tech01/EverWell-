import multer from 'multer';
import { env } from '../config/env.js';

export const ALLOWED_MIME_BY_EXT = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.txt': 'text/plain',
};

export const ALLOWED_MIME_TYPES = new Set(Object.values(ALLOWED_MIME_BY_EXT));

function getLowerExtension(fileName = '') {
  const match = String(fileName).toLowerCase().match(/(\.[a-z0-9]+)$/);
  return match ? match[1] : '';
}

/**
 * Validates actual file content (magic bytes / safe UTF-8 text) against the claimed MIME type.
 */
export function validateFileContentSignature(buffer, mimeType, fileName = '') {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { valid: false, reason: 'Uploaded file is empty.' };
  }

  const ext = getLowerExtension(fileName);
  const expectedMime = ALLOWED_MIME_BY_EXT[ext];
  if (!expectedMime || expectedMime !== mimeType) {
    return {
      valid: false,
      reason: 'File extension does not match an allowed MIME type (PDF, PNG, JPG, WEBP, TXT).',
    };
  }

  if (mimeType === 'application/pdf') {
    const header = buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      return { valid: false, reason: 'File content does not match a valid PDF signature (%PDF-).' };
    }
    return { valid: true };
  }

  if (mimeType === 'image/png') {
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (buffer.length < 8 || !buffer.subarray(0, 8).equals(pngSig)) {
      return { valid: false, reason: 'File content does not match a valid PNG signature.' };
    }
    return { valid: true };
  }

  if (mimeType === 'image/jpeg') {
    if (buffer.length < 3 || buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff) {
      return { valid: false, reason: 'File content does not match a valid JPEG signature.' };
    }
    return { valid: true };
  }

  if (mimeType === 'image/webp') {
    const riff = buffer.subarray(0, 4).toString('ascii');
    const webp = buffer.subarray(8, 12).toString('ascii');
    if (buffer.length < 12 || riff !== 'RIFF' || webp !== 'WEBP') {
      return { valid: false, reason: 'File content does not match a valid WEBP signature.' };
    }
    return { valid: true };
  }

  if (mimeType === 'text/plain') {
    // Reject binary payloads containing NUL bytes
    if (buffer.includes(0x00)) {
      return { valid: false, reason: 'Plain text upload contains binary NUL bytes.' };
    }
    const sample = buffer.subarray(0, 2048).toString('utf8');
    if (/<\s*(?:!doctype\s+html|html|script|iframe|svg)\b/i.test(sample)) {
      return { valid: false, reason: 'HTML or active script content is not permitted in text uploads.' };
    }
    return { valid: true };
  }

  return { valid: false, reason: 'Unsupported file type.' };
}

export const uploadSingleDocument = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxUploadSizeBytes },
  fileFilter: (req, file, cb) => {
    const ext = getLowerExtension(file.originalname || '');
    const expectedMime = ALLOWED_MIME_BY_EXT[ext];
    // STRICT AND check: both extension AND matching MIME type are required
    if (expectedMime && file.mimetype === expectedMime) {
      cb(null, true);
    } else {
      const err = new Error(
        'Unsupported or mismatched file type. Upload valid PDF, PNG, JPG, WEBP, or TXT files with matching MIME type and extension.'
      );
      err.status = 400;
      cb(err);
    }
  },
}).single('file');

export function verifyUploadedFileContent(req, res, next) {
  if (!req.file) return next();
  const check = validateFileContentSignature(req.file.buffer, req.file.mimetype, req.file.originalname);
  if (!check.valid) {
    return res.status(400).json({ error: check.reason });
  }
  return next();
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err?.name === 'ZodError') {
    return res.status(400).json({
      error: 'Validation failed',
      details: err.errors.map((e) => ({ path: e.path.join('.'), message: e.message })),
    });
  }

  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: `File upload error: ${err.message}` });
  }

  const status = err.status || 500;
  if (status >= 500) {
    console.error('[Everwell API Error]', err);
  }
  return res.status(status).json({
    error: err.message || 'Internal server error',
  });
}
