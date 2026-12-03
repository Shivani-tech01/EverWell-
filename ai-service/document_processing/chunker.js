const SECTION_PATTERNS = [
  { regex: /^(?:primary\s+)?diagnosis|final\s+diagnosis|procedure\s+performed/i, label: 'Diagnosis & Procedure' },
  { regex: /^(?:discharge\s+)?medications?|prescriptions?|rx\b|medicines/i, label: 'Discharge Medications' },
  { regex: /^diet(?:ary)?(?:\s+instructions|\s+plan|\s+recommendations)?/i, label: 'Dietary Instructions' },
  { regex: /^activity(?:\s+restrictions|\s+guidelines)?|physiotherapy|exercise/i, label: 'Activity & Mobility Guidelines' },
  { regex: /^wound\s+care|incision\s+care|dressing/i, label: 'Wound & Incision Care' },
  { regex: /^warning\s+signs|red\s+flags|when\s+to\s+seek\s+emergency|emergency/i, label: 'Warning Signs & Escalation' },
  { regex: /^follow[\s-]*up|appointments?|review\s+visit/i, label: 'Follow-Up Schedule' },
  { regex: /^course\s+in\s+hospital|hospital\s+course|clinical\s+summary/i, label: 'Hospital Course Summary' },
  { regex: /^vital\s+signs|discharge\s+vitals|investigations|lab/i, label: 'Vitals & Investigations' },
];

function detectSectionTitle(line) {
  const cleaned = line.replace(/^[\d.\-*#\s]+/, '').replace(/[:\-]+$/, '').trim();
  if (!cleaned || cleaned.length > 70) return null;
  for (const pattern of SECTION_PATTERNS) {
    if (pattern.regex.test(cleaned)) {
      return pattern.label;
    }
  }
  if (/^[A-Z][A-Z\s/&()-]{3,50}$/.test(cleaned)) {
    return cleaned
      .toLowerCase()
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  return null;
}

/**
 * Splits extracted medical document text into section-aware chunks with page tracking.
 */
export function chunkMedicalDocument(text, { documentId, patientId, maxChunkChars = 650 } = {}) {
  if (!text || !text.trim()) return [];

  const lines = text.split(/\r?\n/);
  const sections = [];
  let currentPage = 1;
  let currentSection = {
    sectionTitle: 'General Discharge Overview',
    pageNumber: 1,
    lines: [],
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const pageMatch = line.match(/^---\s*Page\s+(\d+)\s*---$/i);
    if (pageMatch) {
      currentPage = Number(pageMatch[1]) || currentPage;
      continue;
    }

    const detected = detectSectionTitle(line);
    if (detected) {
      if (currentSection.lines.length > 0) {
        sections.push(currentSection);
      }
      currentSection = {
        sectionTitle: detected,
        pageNumber: currentPage,
        lines: [],
      };
      // Keep any inline content after a colon on the heading line
      const colonIdx = line.indexOf(':');
      if (colonIdx !== -1 && line.slice(colonIdx + 1).trim().length > 4) {
        currentSection.lines.push(line.slice(colonIdx + 1).trim());
      }
      continue;
    }

    currentSection.lines.push(line);
  }

  if (currentSection.lines.length > 0) {
    sections.push(currentSection);
  }

  const chunks = [];
  let chunkIndex = 0;

  for (const sec of sections) {
    const fullBody = sec.lines.join('\n').trim();
    if (!fullBody) continue;

    if (fullBody.length <= maxChunkChars) {
      chunks.push({
        document_id: documentId || null,
        patient_id: patientId || null,
        chunk_index: chunkIndex++,
        section_title: sec.sectionTitle,
        page_number: sec.pageNumber,
        content: fullBody,
      });
    } else {
      // Split large sections on line boundaries
      let buf = '';
      for (const line of sec.lines) {
        if ((buf + '\n' + line).length > maxChunkChars && buf.trim()) {
          chunks.push({
            document_id: documentId || null,
            patient_id: patientId || null,
            chunk_index: chunkIndex++,
            section_title: sec.sectionTitle,
            page_number: sec.pageNumber,
            content: buf.trim(),
          });
          buf = line;
        } else {
          buf = buf ? `${buf}\n${line}` : line;
        }
      }
      if (buf.trim()) {
        chunks.push({
          document_id: documentId || null,
          patient_id: patientId || null,
          chunk_index: chunkIndex++,
          section_title: sec.sectionTitle,
          page_number: sec.pageNumber,
          content: buf.trim(),
        });
      }
    }
  }

  return chunks;
}
