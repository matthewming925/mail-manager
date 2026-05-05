import { z } from 'zod';
import { createLogger } from '@mail-manager/shared';
import { ClassificationOutputSchema } from '@mail-manager/schemas';

const logger = createLogger('classifier');

export interface ClassifierResult {
  emailType: string;
  confidence: number;
  rationale: string;
  extractedEntities: Record<string, unknown>;
  recommendedAction: string;
  rawOutput: unknown;
}

const MAX_RETRIES = 3;

export async function classifyEmail(
  emailContent: {
    subject: string | null;
    bodyText: string | null;
    from: string;
  },
  llmCall: (prompt: string, schema: z.ZodType<unknown>) => Promise<unknown>,
  promptText: string,
): Promise<ClassifierResult> {
  const input = `Subject: ${emailContent.subject ?? '(no subject)'}\nFrom: ${emailContent.from}\nBody:\n${emailContent.bodyText ?? '(no body)'}`;

  let lastError: unknown;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const raw = await llmCall(promptText + '\n\n' + input, ClassificationOutputSchema);
      const parsed = ClassificationOutputSchema.parse(raw);

      logger.info({ emailType: parsed.emailType, confidence: parsed.confidence }, 'Classification complete');

      return {
        emailType: parsed.emailType as string,
        confidence: parsed.confidence,
        rationale: parsed.rationale,
        extractedEntities: parsed.extractedEntities as Record<string, unknown>,
        recommendedAction: parsed.recommendedAction as string,
        rawOutput: parsed,
      };
    } catch (err) {
      lastError = err;
      logger.warn({ attempt, error: err }, 'Classification attempt failed');
    }
  }

  logger.error({ error: lastError }, 'All classification attempts failed');
  return {
    emailType: 'UNKNOWN',
    confidence: 0,
    rationale: 'Classification failed after retries',
    extractedEntities: {},
    recommendedAction: 'escalate',
    rawOutput: null,
  };
}
