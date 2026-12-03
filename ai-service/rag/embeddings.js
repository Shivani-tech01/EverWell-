const STOP_WORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'for', 'to', 'of', 'in', 'with',
  'my', 'me', 'i', 'can', 'should', 'what', 'when', 'how', 'about', 'after', 'before', 'please',
  'tell', 'are', 'be', 'do', 'does', 'it', 'this', 'that', 'from', 'by', 'as', 'have', 'has',
  'kya', 'hai', 'mein', 'ko', 'ke', 'ki', 'kab', 'kaise', 'aur', 'mujhe', 'mera', 'meri',
]);

// Bilingual clinical term normalization so Hindi queries match English discharge sections too
const BILINGUAL_SYNONYMS = {
  dawai: ['medicine', 'medication', 'tablet', 'dose', 'dosage', 'drug', 'prescription'],
  dava: ['medicine', 'medication', 'tablet', 'dose', 'dosage'],
  goli: ['tablet', 'medicine', 'medication'],
  khana: ['diet', 'food', 'meal', 'breakfast', 'salt', 'sodium', 'water'],
  bhojan: ['diet', 'food', 'meal', 'nutrition'],
  namak: ['salt', 'sodium', 'diet'],
  chalna: ['walk', 'walking', 'activity', 'exercise', 'mobility'],
  vyayam: ['exercise', 'activity', 'walking', 'physiotherapy'],
  aram: ['rest', 'activity', 'restrictions'],
  jakhm: ['wound', 'incision', 'dressing', 'stitches'],
  tanke: ['stitches', 'wound', 'incision'],
  doctor: ['doctor', 'follow', 'appointment', 'visit', 'review'],
  milna: ['appointment', 'follow', 'visit', 'review'],
  bukhar: ['fever', 'temperature', 'warning', 'emergency'],
  dard: ['pain', 'chest', 'warning', 'symptom'],
  khatra: ['warning', 'emergency', 'red', 'escalation', 'hospital'],
  sans: ['breath', 'breathing', 'shortness', 'warning'],
  bp: ['blood', 'pressure', 'hypertension'],
  sugar: ['glucose', 'diabetes', 'blood'],
};

export function tokenizeClinicalText(text = '') {
  const baseTokens = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));

  const expanded = [...baseTokens];
  for (const token of baseTokens) {
    if (BILINGUAL_SYNONYMS[token]) {
      expanded.push(...BILINGUAL_SYNONYMS[token]);
    }
  }
  return expanded;
}

/**
 * Generates an embedding via Ollama when configured and reachable;
 * otherwise returns null so lexical-semantic scoring is used cleanly.
 */
export async function tryGenerateOllamaEmbedding(text) {
  const provider = (process.env.AI_PROVIDER || 'ollama').toLowerCase();
  if (provider === 'demo') return null;

  const baseUrl = (process.env.OLLAMA_BASE_URL || 'http://localhost:11434').replace(/\/$/, '');
  const model = process.env.OLLAMA_EMBED_MODEL || 'nomic-embed-text';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);

  try {
    const res = await fetch(`${baseUrl}/api/embeddings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, prompt: text.slice(0, 2000) }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data?.embedding) ? data.embedding : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function cosineSimilarity(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length !== vecB.length || vecA.length === 0) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i += 1) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function scoreChunkRelevance(query, chunk, queryEmbedding = null) {
  const queryTokens = tokenizeClinicalText(query);
  const chunkTokens = tokenizeClinicalText(`${chunk.section_title || ''} ${chunk.content || ''}`);
  const chunkSet = new Set(chunkTokens);

  let overlap = 0;
  for (const qt of queryTokens) {
    if (chunkSet.has(qt)) {
      overlap += 1;
    } else if (qt.length >= 4 && chunkTokens.some((ct) => ct.startsWith(qt) || qt.startsWith(ct))) {
      overlap += 0.65;
    }
  }

  const lexicalScore = queryTokens.length > 0 ? overlap / Math.sqrt(queryTokens.length * Math.max(chunkTokens.length, 4)) : 0;
  const vectorScore =
    queryEmbedding && Array.isArray(chunk.embedding_json)
      ? cosineSimilarity(queryEmbedding, chunk.embedding_json)
      : 0;

  return vectorScore > 0 ? vectorScore * 0.65 + lexicalScore * 0.35 : lexicalScore;
}
