import { EXTRACTION_SYSTEM_PROMPT, buildExtractionUserPrompt } from '../prompts/extractionPrompt.js';

function getAiConfig() {
  return {
    provider: (process.env.AI_PROVIDER || 'ollama').toLowerCase(),
    ollamaBaseUrl: (process.env.OLLAMA_BASE_URL || 'http://localhost:11434').replace(/\/$/, ''),
    ollamaChatModel: process.env.OLLAMA_CHAT_MODEL || 'llama3.1:8b',
    llmApiBaseUrl: (process.env.LLM_API_BASE_URL || '').replace(/\/$/, ''),
    llmApiKey: process.env.LLM_API_KEY || '',
    llmChatModel: process.env.LLM_CHAT_MODEL || 'gpt-4o-mini',
  };
}

async function callConfiguredLlm(systemPrompt, userPrompt) {
  const cfg = getAiConfig();
  if (cfg.provider === 'demo') return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    if (cfg.provider === 'openai_compatible' && cfg.llmApiBaseUrl && cfg.llmApiKey) {
      const res = await fetch(`${cfg.llmApiBaseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.llmApiKey}`,
        },
        body: JSON.stringify({
          model: cfg.llmChatModel,
          temperature: 0.1,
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
      return content ? { provider: 'openai_compatible', model: cfg.llmChatModel, content } : null;
    }

    // Default: Ollama local API
    const res = await fetch(`${cfg.ollamaBaseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: cfg.ollamaChatModel,
        stream: false,
        options: { temperature: 0.1 },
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
    return content ? { provider: 'ollama', model: cfg.ollamaChatModel, content } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function tryParseJson(rawText) {
  if (!rawText) return null;
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * Deterministic clinical section parser used when Ollama/LLM is unconfigured or offline.
 * Clearly flagged as `demo_heuristic` so the doctor verifies every extracted field.
 */
export function heuristicExtractDischargeDraft(text = '', documentTitle = 'Discharge Summary') {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const sectionBuckets = {
    diagnosis: [],
    medications: [],
    diet: [],
    activity: [],
    warnings: [],
    followup: [],
    other: [],
  };

  let active = 'other';
  for (const line of lines) {
    if (/^(?:primary\s+)?diagnosis|final\s+diagnosis|procedure/i.test(line)) {
      active = 'diagnosis';
      const after = line.split(/[:\-]/).slice(1).join(':').trim();
      if (after) sectionBuckets.diagnosis.push(after);
      continue;
    }
    if (/^(?:discharge\s+)?medications?|prescriptions?|rx\b|medicines/i.test(line)) {
      active = 'medications';
      continue;
    }
    if (/^diet|nutrition|food/i.test(line)) {
      active = 'diet';
      const after = line.split(/[:\-]/).slice(1).join(':').trim();
      if (after) sectionBuckets.diet.push(after);
      continue;
    }
    if (/^activity|mobility|exercise|restrictions|physiotherapy/i.test(line)) {
      active = 'activity';
      const after = line.split(/[:\-]/).slice(1).join(':').trim();
      if (after) sectionBuckets.activity.push(after);
      continue;
    }
    if (/^warning\s+signs|red\s+flags|emergency|escalation/i.test(line)) {
      active = 'warnings';
      const after = line.split(/[:\-]/).slice(1).join(':').trim();
      if (after) sectionBuckets.warnings.push(after);
      continue;
    }
    if (/^follow[\s-]*up|appointment|review/i.test(line)) {
      active = 'followup';
      const after = line.split(/[:\-]/).slice(1).join(':').trim();
      if (after) sectionBuckets.followup.push(after);
      continue;
    }

    sectionBuckets[active].push(line.replace(/^[\d.\-*•\s]+/, '').trim());
  }

  // Parse medications with regex for common Indian discharge formats (e.g., "Tab. Ecosprin 75 mg - OD after breakfast x 30 days")
  const medLines =
    sectionBuckets.medications.length > 0
      ? sectionBuckets.medications
      : lines.filter((l) => /\b(tab\.?|cap\.?|syp\.?|inj\.?|mg|mcg|ml|od|bd|tds|hs)\b/i.test(l));

  const medications = medLines.slice(0, 10).map((raw) => {
    const doseMatch = raw.match(/(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu|units?))/i);
    const daysMatch = raw.match(/(?:for|x)\s*(\d+)\s*days?/i);
    const freqUpper = raw.toUpperCase();
    let frequency = 'Once daily';
    let timing_slots = ['08:00 AM'];

    if (/\bBD\b|TWICE|1-0-1/i.test(freqUpper)) {
      frequency = 'Twice daily';
      timing_slots = ['08:00 AM', '08:00 PM'];
    } else if (/\bTDS\b|THRICE|1-1-1/i.test(freqUpper)) {
      frequency = 'Three times daily';
      timing_slots = ['08:00 AM', '02:00 PM', '08:00 PM'];
    } else if (/\bHS\b|NIGHT|BEDTIME|0-0-1/i.test(freqUpper)) {
      frequency = 'Once daily at bedtime';
      timing_slots = ['09:30 PM'];
    } else if (/\bSOS\b|AS NEEDED/i.test(freqUpper)) {
      frequency = 'As needed (SOS)';
      timing_slots = ['As directed'];
    }

    const foodRelation = /before\s+(?:food|meal|breakfast)/i.test(raw)
      ? 'Before food'
      : /empty\s+stomach/i.test(raw)
        ? 'On empty stomach'
        : 'After food';

    const namePart = raw
      .replace(/^[\d.\-*•\s]+/, '')
      .split(/[-–—|]/)[0]
      .replace(/\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu|units?).*$/i, '')
      .trim();

    return {
      medicine_name: namePart || raw.slice(0, 40),
      dosage: doseMatch ? doseMatch[1] : 'Verify dosage from original summary',
      frequency,
      timing_slots,
      food_relation: foodRelation,
      duration_days: daysMatch ? Number(daysMatch[1]) : 14,
      instructions: raw,
    };
  });

  const diagnosisText =
    sectionBuckets.diagnosis.join(' ').trim() ||
    `Post-discharge home recovery extracted from "${documentTitle}". Doctor review required to confirm final diagnosis summary.`;

  const dietary =
    sectionBuckets.diet.length > 0
      ? sectionBuckets.diet
      : ['Low-sodium, balanced home-cooked meals as tolerated (doctor to review and customize).'];

  const activity =
    sectionBuckets.activity.length > 0
      ? sectionBuckets.activity
      : ['Gradual light indoor walking; avoid heavy lifting until follow-up review (doctor to confirm).'];

  const warnings =
    sectionBuckets.warnings.length > 0
      ? sectionBuckets.warnings
      : [
          'Persistent fever above 100.4°F (38°C)',
          'Sudden shortness of breath, chest pain, or dizziness',
          'Increased swelling, redness, or discharge at surgical/procedure site',
        ];

  const followUpAppointments =
    sectionBuckets.followup.length > 0
      ? sectionBuckets.followup.slice(0, 3).map((item, idx) => ({
          title: item.slice(0, 120),
          days_from_discharge: idx === 0 ? 7 : 14,
          appointment_type: 'In-Person Follow-up',
          preparation_notes: 'Bring original discharge summary and home vital log.',
        }))
      : [
          {
            title: 'Post-Discharge Specialist Review',
            days_from_discharge: 7,
            appointment_type: 'In-Person Follow-up',
            preparation_notes: 'Carry discharge summary and current medication list.',
          },
        ];

  return {
    title: `${documentTitle.replace(/\.[^.]+$/, '')} — Home Recovery Plan`,
    diagnosis_summary: diagnosisText,
    discharge_date: new Date().toISOString().slice(0, 10),
    recovery_duration_days: 30,
    medications,
    dietary_instructions: dietary,
    activity_restrictions: activity,
    warning_signs: warnings,
    escalation_instructions:
      'Contact your assigned doctor or visit the nearest hospital emergency department immediately if any listed warning sign occurs.',
    follow_up_appointments: followUpAppointments,
    timeline_milestones: [
      { day_range: 'Days 1-7', focus: 'Medication adherence, rest, hydration, and daily symptom check-ins' },
      { day_range: 'Days 8-14', focus: 'First follow-up review, gradual indoor mobility, and vital monitoring' },
      { day_range: 'Days 15-30', focus: 'Progressive return to routine activities as cleared by physician' },
    ],
  };
}

/**
 * Generates a structured recovery plan DRAFT from extracted discharge summary text.
 * Always requires explicit doctor review and approval before patient activation.
 */
export async function extractStructuredRecoveryDraft({ text, documentTitle, patientContext = '' }) {
  const userPrompt = buildExtractionUserPrompt(text, patientContext);
  const llmResponse = await callConfiguredLlm(EXTRACTION_SYSTEM_PROMPT, userPrompt);

  if (llmResponse) {
    const parsed = tryParseJson(llmResponse.content);
    if (parsed && parsed.diagnosis_summary) {
      return {
        draft: parsed,
        aiProvider: llmResponse.provider,
        aiModel: llmResponse.model,
        notice: `Structured draft generated by ${llmResponse.provider} (${llmResponse.model}). Doctor must verify and approve before patient access.`,
      };
    }
  }

  const fallbackDraft = heuristicExtractDischargeDraft(text, documentTitle);
  return {
    draft: fallbackDraft,
    aiProvider: 'demo_heuristic',
    aiModel: 'clinical-section-parser-v1',
    notice:
      'External LLM (Ollama / OpenAI-compatible) is not connected. Draft was parsed using Everwell local clinical-section heuristics in Demo Mode. Doctor verification and approval are mandatory.',
  };
}
