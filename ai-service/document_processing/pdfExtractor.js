import fs from 'node:fs/promises';

/**
 * Extracts text page-by-page from a PDF buffer or file path using pdfjs-dist.
 */
export async function extractTextFromPdf(input) {
  const buffer = Buffer.isBuffer(input) ? input : await fs.readFile(input);
  const data = new Uint8Array(buffer);

  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loadingTask = pdfjsLib.getDocument({
    data,
    useSystemFonts: true,
    disableFontFace: true,
    isEvalSupported: false,
  });

  const pdfDocument = await loadingTask.promise;
  const pages = [];

  for (let pageNum = 1; pageNum <= pdfDocument.numPages; pageNum += 1) {
    const page = await pdfDocument.getPage(pageNum);
    const content = await page.getTextContent();
    const lines = [];
    let lastY = null;
    let currentLine = [];

    for (const item of content.items) {
      if (!('str' in item)) continue;
      const y = Math.round(item.transform[5]);
      if (lastY !== null && Math.abs(y - lastY) > 4) {
        lines.push(currentLine.join(' ').trim());
        currentLine = [];
      }
      currentLine.push(item.str);
      lastY = y;
    }
    if (currentLine.length) {
      lines.push(currentLine.join(' ').trim());
    }

    const pageText = lines.filter(Boolean).join('\n');
    pages.push({ pageNumber: pageNum, text: pageText });
  }

  const fullText = pages
    .map((p) => `--- Page ${p.pageNumber} ---\n${p.text}`)
    .join('\n\n')
    .trim();

  const characterCount = pages.reduce((sum, p) => sum + p.text.replace(/\s+/g, '').length, 0);

  return {
    method: 'pdfjs',
    pageCount: pdfDocument.numPages,
    pages,
    text: fullText,
    appearsScanned: characterCount < 40,
    confidence: characterCount >= 40 ? 96 : 20,
  };
}
