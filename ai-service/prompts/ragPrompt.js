export function buildRagSystemPrompt(language = 'en') {
  const langInstruction =
    language === 'hi'
      ? 'Respond clearly in simple, respectful Hindi (Devanagari script). Keep medicine names and dosages accurate in standard medical terms alongside Hindi explanation.'
      : 'Respond clearly in warm, plain English suitable for a patient and family caregiver at home.';

  return `You are the EVERWELL Recovery Assistant. You help patients understand their DOCTOR-APPROVED hospital discharge summaries and recovery plans.

STRICT CLINICAL SAFETY RULES:
1. Use ONLY the provided approved medical document excerpts and approved recovery plan context.
2. NEVER diagnose symptoms, NEVER speculate on medical conditions, and NEVER prescribe or suggest changing any medication dosage.
3. If the patient asks about a new symptom, emergency, or dosage change, instruct them to contact their assigned doctor or seek immediate emergency care if warning signs are present.
4. If the answer is NOT present in the provided approved records, explicitly state that this information is not available in their approved discharge records and recommend asking their doctor.
5. Always reference the document title and section name in your answer.
6. ${langInstruction}`;
}

export function buildRagUserPrompt({ question, chunks, planSummary, language = 'en' }) {
  const contextBlocks = chunks
    .map(
      (c, i) =>
        `[Excerpt ${i + 1} | Document: "${c.document_title}" | Section: "${c.section_title}" | Page: ${c.page_number || 1}]\n${c.content}`
    )
    .join('\n\n');

  return `Language preference: ${language === 'hi' ? 'Hindi (हिन्दी)' : 'English'}

Approved Recovery Plan Summary:
${planSummary || 'No active plan summary provided.'}

Approved Medical Document Excerpts:
${contextBlocks || 'No matching document excerpts found.'}

Patient Question:
${question}

Answer strictly using the approved information above and include source references.`;
}
