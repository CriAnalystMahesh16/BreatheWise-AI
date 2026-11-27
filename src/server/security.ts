import { isRecord } from '../shared/errorUtils.ts';
import type { DailyPlanOutput } from '../shared/types.ts';
import { dailyPlanOutputSchema } from '../shared/validation.ts';

export const STANDARD_CLINICAL_DISCLAIMER =
  'Educational air-quality planning only — not medical advice. Consult a qualified clinician for respiratory or cardiovascular symptoms, and follow your prescribed care plan.';

const UNSAFE_MEDICAL_PATTERNS: RegExp[] = [
  /\bstop taking\b.*\b(inhaler|medication|medicine|steroid|albuterol|pills?)\b/i,
  /\breplace your\b.*\b(inhaler|medication|prescription)\b/i,
  /\byou do not need\b.*\b(doctor|hospital|emergency|911)\b/i,
  /\bguaranteed to cure\b/i,
  /\bdiagnose you with\b/i,
];

/**
 * Redacts API keys and bearer tokens from error strings before logging or returning responses.
 */
export function redactSecrets(input: unknown): string {
  const raw = input instanceof Error ? input.message : String(input ?? 'Unknown error');
  return raw
    .replace(/([?&]key=)[^&\s"']+/gi, '$1[REDACTED]')
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_API_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]');
}

/**
 * Collapses upstream Google API RPC error payloads into a concise, single-line
 * redacted log summary so raw multi-line ErrorInfo JSON blobs are never written to stderr.
 */
export function summarizeErrorForLog(input: unknown): string {
  const redacted = redactSecrets(input).trim();
  const jsonStart = redacted.indexOf('{');
  const jsonEnd = redacted.lastIndexOf('}');
  if (jsonStart !== -1 && jsonEnd > jsonStart) {
    try {
      const parsed: unknown = JSON.parse(redacted.slice(jsonStart, jsonEnd + 1));
      if (isRecord(parsed) && isRecord(parsed.error)) {
        const parts = [
          typeof parsed.error.code === 'number' ? `HTTP ${parsed.error.code}` : '',
          typeof parsed.error.status === 'string' ? parsed.error.status : '',
          typeof parsed.error.message === 'string' ? parsed.error.message : '',
        ].filter(Boolean);
        if (parts.length > 0) {
          const prefix = jsonStart > 0 ? `${redacted.slice(0, jsonStart).trim()} ` : '';
          return `${prefix}${parts.join(' - ')}`.replace(/\s+/g, ' ').trim();
        }
      }
    } catch {
      // Ignore non-JSON bodies
    }
  }
  return redacted.replace(/\s+/g, ' ').slice(0, 280);
}

/**
 * Checks AI-generated text for unsafe medical imperatives.
 */
export function containsUnsafeMedicalGuidance(text: string): boolean {
  return UNSAFE_MEDICAL_PATTERNS.some((pattern) => pattern.test(text));
}

/**
 * Validates and hardens a Gemini-generated daily plan before returning it to the client.
 */
export function validateAndHardenPlanOutput(candidate: unknown): {
  ok: true;
  plan: DailyPlanOutput;
} | {
  ok: false;
  reason: string;
} {
  const parsed = dailyPlanOutputSchema.safeParse(candidate);
  if (!parsed.success) {
    return {
      ok: false,
      reason: 'Generated plan failed structural schema validation.',
    };
  }

  const plan = parsed.data;
  const combinedText = [
    plan.headline,
    plan.summary,
    ...plan.recommendations,
    ...plan.indoorAirActions,
    ...plan.timeBlocks.map((b) => `${b.activity} ${b.guidance} ${b.precaution}`),
  ].join(' ');

  if (containsUnsafeMedicalGuidance(combinedText)) {
    return {
      ok: false,
      reason: 'Generated plan was blocked by clinical safety validation.',
    };
  }

  return {
    ok: true,
    plan: {
      ...plan,
      safetyDisclaimer: STANDARD_CLINICAL_DISCLAIMER,
    },
  };
}

/**
 * Validates assistant reply text and ensures non-diagnostic safety boundaries.
 */
export function hardenAssistantReply(rawReply: string): {
  safe: boolean;
  reply: string;
  safetyNotice: string;
} {
  const trimmed = rawReply.trim();
  if (!trimmed) {
    return {
      safe: false,
      reply:
        'I could not generate a complete answer right now. Please try rephrasing your air quality question.',
      safetyNotice: STANDARD_CLINICAL_DISCLAIMER,
    };
  }

  if (containsUnsafeMedicalGuidance(trimmed)) {
    return {
      safe: false,
      reply:
        'For medication adjustments or acute breathing symptoms, please consult your clinician or local medical guidance directly. I can help interpret the current pollutant levels and suggest general outdoor timing adjustments.',
      safetyNotice: STANDARD_CLINICAL_DISCLAIMER,
    };
  }

  return {
    safe: true,
    reply: trimmed,
    safetyNotice: STANDARD_CLINICAL_DISCLAIMER,
  };
}
