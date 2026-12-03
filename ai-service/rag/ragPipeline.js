import { buildRagSystemPrompt, buildRagUserPrompt } from '../prompts/ragPrompt.js';
import { tryGenerateOllamaEmbedding, scoreChunkRelevance } from './embeddings.js';

const UNSAFE_DIAGNOSIS_OR_PRESCRIBE_REGEX =
  /\b(diagnose|what disease do i have|can i stop taking|double my dose|increase my dose|change my dosage|prescribe me|new medicine for|substitute medicine|kya main dawai band kar du|dose badha du)\b/i;

async function callRagLlm(systemPrompt, userPrompt) {
  const provider = (process.env.AI_PROVIDER || 'ollama').toLowerCase();
  if (provider === 'demo') return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    if (provider === 'openai_compatible' && process.env.LLM_API_BASE_URL && process.env.LLM_API_KEY) {
      const res = await fetch(`${process.env.LLM_API_BASE_URL.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.LLM_API_KEY}`,
        },
        body: JSON.stringify({
          model: process.env.LLM_CHAT_MODEL || 'gpt-4o-mini',
          temperature: 0.2,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const data = await res.json();
      const content = data?.choices?.[0]?.message?.content;
      return content ? { provider: 'openai_compatible', content } : null;
    }

    const baseUrl = (process.env.OLLAMA_BASE_URL || 'http://localhost:11434').replace(/\/$/, '');
    const model = process.env.OLLAMA_CHAT_MODEL || 'llama3.1:8b';
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        options: { temperature: 0.2 },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    const content = data?.message?.content;
    return content ? { provider: 'ollama', content } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function buildSafetyRefusal(language, escalationInstructions) {
  if (language === 'hi') {
    return (
      'मैं कोई नया रोग निदान (diagnosis) नहीं कर सकता और न ही किसी दवा की खुराक (dosage) बदलने या नई दवा लिखने की सलाह दे सकता हूँ। ' +
      'कृपया किसी भी दवा में बदलाव या नए लक्षणों के लिए अपने निर्धारित डॉक्टर से संपर्क करें।' +
      (escalationInstructions ? `\n\nआपातकालीन निर्देश (डॉक्टर द्वारा अनुमोदित): ${escalationInstructions}` : '')
    );
  }
  return (
    'I cannot diagnose new symptoms, prescribe medications, or recommend changing your prescribed dosage. ' +
    'Please contact your assigned doctor before making any medication changes or if you notice new symptoms.' +
    (escalationInstructions ? `\n\nDoctor-approved escalation instructions: ${escalationInstructions}` : '')
  );
}

function buildGroundedFallbackAnswer({ language, topChunks, question, planSummary }) {
  if (!topChunks || topChunks.length === 0) {
    if (language === 'hi') {
      return (
        'आपके डॉक्टर द्वारा अनुमोदित डिस्चार्ज सारांश और रिकवरी प्लान में इस प्रश्न से संबंधित जानकारी उपलब्ध नहीं है। ' +
        'कृपया सटीक मार्गदर्शन के लिए अपने निर्धारित डॉक्टर या अस्पताल की देखभाल टीम से संपर्क करें।'
      );
    }
    return (
      'This specific information is not available in your doctor-approved discharge summary or active recovery plan. ' +
      'Please reach out to your assigned doctor or care team for guidance.'
    );
  }

  const bullets = topChunks
    .map(
      (c) =>
        `• **${c.section_title}** (${c.document_title}, Page ${c.page_number || 1}):\n  ${c.content.replace(/\n+/g, ' ')}`
    )
    .join('\n\n');

  if (language === 'hi') {
    return (
      `आपके डॉक्टर द्वारा अनुमोदित रिकॉर्ड के आधार पर relevant जानकारी नीचे दी गई है:\n\n${bullets}\n\n` +
      'नोट: यह उत्तर केवल आपके अनुमोदित डिस्चार्ज दस्तावेज़ों से लिया गया है। किसी भी दवा में बदलाव या नए लक्षणों के लिए कृपया अपने डॉक्टर से परामर्श लें।'
    );
  }

  return (
    `Based on your doctor-approved recovery records, here is the relevant guidance for your question ("${question}"):\n\n${bullets}\n\n` +
    (planSummary ? `Active Plan Context: ${planSummary}\n\n` : '') +
    'Note: This guidance is retrieved strictly from your doctor-approved documents and does not replace clinical advice.'
  );
}

/**
 * Grounded, source-linked RAG pipeline restricted strictly to authorized & approved chunks.
 */
export async function answerPatientRecoveryQuestion({
  question,
  language = 'en',
  approvedChunks = [],
  planSummary = '',
  escalationInstructions = '',
}) {
  const normalizedLang = language === 'hi' ? 'hi' : 'en';

  // Hard clinical guardrail against diagnosis or medication dose modifications
  if (UNSAFE_DIAGNOSIS_OR_PRESCRIBE_REGEX.test(question)) {
    return {
      answer: buildSafetyRefusal(normalizedLang, escalationInstructions),
      sources: [],
      safetyGuardTriggered: true,
      aiProvider: 'clinical-guardrail',
      language: normalizedLang,
    };
  }

  const queryEmbedding = await tryGenerateOllamaEmbedding(question);

  const scored = approvedChunks
    .map((chunk) => ({
      ...chunk,
      score: scoreChunkRelevance(question, chunk, queryEmbedding),
    }))
    .filter((c) => c.score > 0.04)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const sources = scored.map((c) => ({
    documentId: c.document_id,
    documentTitle: c.document_title,
    sectionTitle: c.section_title,
    pageNumber: c.page_number || 1,
    relevanceScore: Number(c.score.toFixed(3)),
    excerpt: c.content.slice(0, 260) + (c.content.length > 260 ? '…' : ''),
  }));

  if (scored.length > 0) {
    const systemPrompt = buildRagSystemPrompt(normalizedLang);
    const userPrompt = buildRagUserPrompt({
      question,
      chunks: scored,
      planSummary,
      language: normalizedLang,
    });
    const llmResult = await callRagLlm(systemPrompt, userPrompt);
    if (llmResult) {
      return {
        answer: llmResult.content,
        sources,
        safetyGuardTriggered: false,
        aiProvider: llmResult.provider,
        language: normalizedLang,
      };
    }
  }

  return {
    answer: buildGroundedFallbackAnswer({
      language: normalizedLang,
      topChunks: scored,
      question,
      planSummary,
    }),
    sources,
    safetyGuardTriggered: false,
    aiProvider: 'grounded_extractive_demo',
    aiNotice:
      'Ollama / external LLM is not connected. Answering strictly via grounded document retrieval from approved records.',
    language: normalizedLang,
  };
}
