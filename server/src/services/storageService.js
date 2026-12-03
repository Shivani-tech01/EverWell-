import fs from 'node:fs/promises';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { supabaseAdmin } from '../config/supabase.js';

const localUploadDir = path.resolve(env.serverDir, 'uploads');

function sanitizeFolderSegment(folder = 'general') {
  return String(folder).replace(/[^a-zA-Z0-9_-]/g, '') || 'general';
}

export function sanitizeDownloadFilename(name = 'document') {
  const base = path.basename(String(name || 'document')).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base || 'document';
}

/**
 * Resolves a local upload path strictly inside server/uploads with path-traversal protection.
 */
export function resolveSafeLocalUploadPath(storagePath) {
  if (!storagePath || typeof storagePath !== 'string') {
    throw new Error('Invalid storage path');
  }
  if (storagePath.includes('\0') || /^[a-zA-Z]:/.test(storagePath) || path.isAbsolute(storagePath)) {
    throw new Error('Unauthorized storage path rejected');
  }
  const segments = storagePath.split(/[\\/]+/);
  if (segments.some((seg) => seg === '..' || seg === '.')) {
    throw new Error('Path traversal segment rejected');
  }

  const fullPath = path.resolve(localUploadDir, ...segments);
  const safePrefix = localUploadDir.endsWith(path.sep) ? localUploadDir : `${localUploadDir}${path.sep}`;
  if (!fullPath.startsWith(safePrefix)) {
    throw new Error('Unauthorized storage path traversal attempt blocked');
  }
  return fullPath;
}

export async function savePrivateFile({ buffer, originalName, mimeType, bucketType = 'medical', folder = 'general' }) {
  const safeFolder = sanitizeFolderSegment(folder);
  const safeName = sanitizeDownloadFilename(originalName || 'document');
  const storagePath = `${safeFolder}/${Date.now()}-${uuidv4().slice(0, 8)}-${safeName}`;
  const bucket = bucketType === 'hospital' ? env.hospitalBucket : env.medicalBucket;

  if (!env.demoMode && supabaseAdmin) {
    const { error } = await supabaseAdmin.storage.from(bucket).upload(storagePath, buffer, {
      contentType: mimeType || 'application/octet-stream',
      upsert: false,
    });
    if (error) {
      throw new Error(`Supabase private storage upload failed: ${error.message}`);
    }
    return { storagePath, bucket, provider: 'supabase_private_storage' };
  }

  const relativePath = `${bucket}/${storagePath}`;
  const absPath = resolveSafeLocalUploadPath(relativePath);
  await fs.mkdir(path.dirname(absPath), { recursive: true });
  await fs.writeFile(absPath, buffer);
  return { storagePath: relativePath, bucket, provider: 'local_private_demo_storage' };
}

export async function downloadPrivateFileBuffer({ storagePath, bucketType = 'medical' }) {
  if (!storagePath) {
    throw new Error('No storage path available for document');
  }
  const bucket = bucketType === 'hospital' ? env.hospitalBucket : env.medicalBucket;

  if (!env.demoMode && supabaseAdmin) {
    const { data, error } = await supabaseAdmin.storage.from(bucket).download(storagePath);
    if (error || !data) {
      throw new Error(`Supabase private storage download failed: ${error?.message || 'Empty file'}`);
    }
    const arrayBuf = await data.arrayBuffer();
    return Buffer.from(arrayBuf);
  }

  const fullPath = resolveSafeLocalUploadPath(storagePath);
  return fs.readFile(fullPath);
}

export async function createAuthorizedSignedUrl({
  storagePath,
  bucketType = 'medical',
  requestedByUserId,
  fileName = 'document',
}) {
  if (!storagePath) return null;
  const bucket = bucketType === 'hospital' ? env.hospitalBucket : env.medicalBucket;

  if (!env.demoMode && supabaseAdmin) {
    const { data, error } = await supabaseAdmin.storage
      .from(bucket)
      .createSignedUrl(storagePath, env.signedUrlExpirySeconds, {
        download: sanitizeDownloadFilename(fileName),
      });
    if (error) throw new Error(error.message);
    return {
      signedUrl: data.signedUrl,
      expiresInSeconds: env.signedUrlExpirySeconds,
    };
  }

  const token = jwt.sign(
    {
      storagePath,
      requestedByUserId,
      fileName: sanitizeDownloadFilename(fileName),
      purpose: 'private_file_download',
    },
    env.jwtSecret,
    { expiresIn: env.signedUrlExpirySeconds }
  );

  return {
    signedUrl: `/api/documents/signed/${token}`,
    expiresInSeconds: env.signedUrlExpirySeconds,
  };
}

export function resolveLocalSignedToken(token) {
  const decoded = jwt.verify(token, env.jwtSecret);
  if (decoded.purpose !== 'private_file_download' || !decoded.storagePath) {
    throw new Error('Invalid signed URL token');
  }
  const fullPath = resolveSafeLocalUploadPath(decoded.storagePath);
  return {
    fullPath,
    fileName: sanitizeDownloadFilename(decoded.fileName || path.basename(fullPath)),
    requestedByUserId: decoded.requestedByUserId || null,
  };
}
