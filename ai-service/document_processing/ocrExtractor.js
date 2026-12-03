import fs from 'node:fs/promises';
import { extractTextFromPdf } from './pdfExtractor.js';

/**
 * Extracts text from images using Tesseract.js OCR.
 * Note: OCR extracts machine-readable text only and does NOT prove document authenticity.
 */
export async function extractTextWithOcr(input) {
  const buffer = Buffer.isBuffer(input) ? input : await fs.readFile(input);
  const Tesseract = await import('tesseract.js');
  const recognize = Tesseract.recognize || Tesseract.default?.recognize;

  const result = await recognize(buffer, 'eng', {
    logger: () => {},
  });

  const text = (result?.data?.text || '').trim();
  const confidence = Number((result?.data?.confidence ?? 0).toFixed(2));

  return {
    method: 'tesseract_ocr',
    pageCount: 1,
    pages: [{ pageNumber: 1, text }],
    text,
    confidence,
    disclaimer: 'OCR extracts text only and does not verify legal or clinical document authenticity.',
  };
}

/**
 * Unified document text extraction dispatcher for PDF, images, and plain text.
 */
export async function extractDocumentText({ buffer, filePath, mimeType = '', fileName = '' }) {
  const lowerName = (fileName || '').toLowerCase();
  const lowerMime = (mimeType || '').toLowerCase();
  const source = buffer || (filePath ? await fs.readFile(filePath) : null);

  if (!source) {
    throw new Error('No file buffer or path provided for extraction.');
  }

  if (lowerMime.includes('text/plain') || lowerName.endsWith('.txt') || lowerName.endsWith('.md')) {
    const text = source.toString('utf8').trim();
    return {
      method: 'plain_text',
      pageCount: 1,
      pages: [{ pageNumber: 1, text }],
      text,
      confidence: 100,
    };
  }

  if (lowerMime.includes('pdf') || lowerName.endsWith('.pdf')) {
    try {
      const pdfRes = await extractTextFromPdf(source);
      if (pdfRes.text && !pdfRes.appearsScanned) {
        return pdfRes;
      }
      return {
        ...pdfRes,
        warning:
          'PDF appears to contain minimal selectable text (possibly a scanned image PDF). Please review extracted fields carefully or upload a high-resolution image for OCR.',
      };
    } catch (err) {
      return {
        method: 'pdfjs_error_fallback',
        pageCount: 1,
        pages: [{ pageNumber: 1, text: '' }],
        text: '',
        confidence: 0,
        warning: `PDF parsing encountered an error (${err.message}). Please upload a standard text-based PDF, image, or text summary.`,
      };
    }
  }

  if (
    lowerMime.startsWith('image/') ||
    /\.(png|jpg|jpeg|webp|bmp|tif|tiff)$/i.test(lowerName)
  ) {
    return extractTextWithOcr(source);
  }

  // Fallback for unknown text-like uploads
  const fallbackText = source.toString('utf8').replace(/[^\x09\x0A\x0D\x20-\x7E]/g, ' ').trim();
  return {
    method: 'fallback_text',
    pageCount: 1,
    pages: [{ pageNumber: 1, text: fallbackText }],
    text: fallbackText,
    confidence: fallbackText.length > 30 ? 70 : 10,
  };
}
