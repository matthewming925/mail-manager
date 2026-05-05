import { z } from 'zod';
import { createLogger, generateTraceId } from '@mail-manager/shared';
import { classifyEmail } from './classifier.js';
import { extractEntities } from './extractor.js';
import { evaluateSendPolicy } from './policy.js';
import {
  EMAIL_CLASSIFICATION_PROMPT,
  ENTITY_EXTRACTION_PROMPT,
  SAFE_SEND_POLICY_EVALUATION_PROMPT,
} from '@mail-manager/prompts';
import type { ClassifierResult } from './classifier.js';
import type { ExtractorResult } from './extractor.js';
import type { PolicyResult } from './policy.js';

const logger = createLogger('email-agent');

export interface EmailProcessingResult {
  traceId: string;
  classification: ClassifierResult;
  extraction: ExtractorResult;
  policy: PolicyResult;
}

export type LLMCall = (prompt: string, schema: z.ZodType<unknown>) => Promise<unknown>;

export interface EmailAgent {
  processEmail(email: {
    id: string;
    subject: string | null;
    bodyText: string | null;
    from: string;
  }): Promise<EmailProcessingResult>;
}

/**
 * Creates an email agent with the given LLM callable.
 * The llmCall is injected so the agent remains provider-agnostic.
 */
export function createEmailAgent(llmCall: LLMCall): EmailAgent {
  return {
    async processEmail(email) {
      const traceId = generateTraceId();
      logger.info({ traceId, emailId: email.id, from: email.from }, 'Processing email');

      // Run classification and extraction in parallel (they're independent)
      const [classification, extraction] = await Promise.all([
        classifyEmail(email, llmCall, EMAIL_CLASSIFICATION_PROMPT),
        extractEntities(email, llmCall, ENTITY_EXTRACTION_PROMPT),
      ]);

      // Then evaluate policy using the extraction result
      const policy = await evaluateSendPolicy(extraction, email, llmCall, SAFE_SEND_POLICY_EVALUATION_PROMPT);

      logger.info(
        { traceId, emailType: classification.emailType, tier: policy.tier },
        'Email processing complete',
      );

      return { traceId, classification, extraction, policy };
    },
  };
}
