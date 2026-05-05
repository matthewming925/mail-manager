import { z } from 'zod';
import { createLogger } from '@mail-manager/shared';
import { PolicyEvaluationSchema } from '@mail-manager/schemas';
import type { ExtractorResult } from './extractor.js';

const logger = createLogger('policy');

export interface PolicyResult {
  tier: 1 | 2 | 3;
  canAutoSend: boolean;
  requiresApproval: boolean;
  reason: string;
  conditions: string[];
}

export async function evaluateSendPolicy(
  extraction: ExtractorResult,
  emailContent: { subject: string | null; bodyText: string | null; from: string },
  llmCall: (prompt: string, schema: z.ZodType<unknown>) => Promise<unknown>,
  promptText: string,
): Promise<PolicyResult> {
  // Hard rules: Tier 3 — never auto-send
  const suspiciousSignals = [
    extraction.flags.signalsRejection === false && // not a rejection
    (emailContent.from.includes('noreply') || emailContent.from.includes('no-reply')),
  ];

  if (
    emailContent.bodyText?.toLowerCase().includes('salary') ||
    emailContent.bodyText?.toLowerCase().includes('compensation') ||
    emailContent.bodyText?.toLowerCase().includes('equity') ||
    emailContent.bodyText?.toLowerCase().includes('visa') ||
    emailContent.bodyText?.toLowerCase().includes('background check') ||
    emailContent.bodyText?.toLowerCase().includes('legal')
  ) {
    logger.info({ tier: 3, reason: 'sensitive topic detected' }, 'Policy evaluation: Tier 3');
    return {
      tier: 3,
      canAutoSend: false,
      requiresApproval: true,
      reason: 'Sensitive topic (compensation, legal, visa) requires human review',
      conditions: ['human_review_required'],
    };
  }

  if (extraction.flags.signalsRejection) {
    logger.info({ tier: 2, reason: 'rejection signal' }, 'Policy evaluation: Tier 2');
    return {
      tier: 2,
      canAutoSend: false,
      requiresApproval: true,
      reason: 'Rejection signal detected — user should review before any action',
      conditions: ['await_user_confirmation'],
    };
  }

  // Low confidence always goes to approval
  if (extraction.confidence < 0.6) {
    logger.info({ tier: 2, reason: 'low confidence', confidence: extraction.confidence }, 'Policy evaluation: Tier 2');
    return {
      tier: 2,
      canAutoSend: false,
      requiresApproval: true,
      reason: `Low extraction confidence (${extraction.confidence.toFixed(2)}) — approval required`,
      conditions: ['confidence_threshold_not_met'],
    };
  }

  // Check with LLM for nuanced evaluation
  try {
    const context = `
Extraction:
- emailType: ${extraction.emailType}
- confidence: ${extraction.confidence}
- companyName: ${extraction.companyName}
- recruiterName: ${extraction.recruiterName}
- actionRequired: ${extraction.actionRequired}
- flags: ${JSON.stringify(extraction.flags)}

Email From: ${emailContent.from}
Subject: ${emailContent.subject ?? 'none'}
Body excerpt: ${(emailContent.bodyText ?? '').slice(0, 300)}
`.trim();

    const raw = await llmCall(promptText + '\n\n' + context, PolicyEvaluationSchema);
    const parsed = PolicyEvaluationSchema.parse(raw);

    return {
      tier: parsed.tier as 1 | 2 | 3,
      canAutoSend: parsed.canAutoSend,
      requiresApproval: parsed.requiresApproval,
      reason: parsed.reason,
      conditions: parsed.conditions,
    };
  } catch (err) {
    logger.warn({ error: err }, 'LLM policy evaluation failed, defaulting to Tier 2');
    return {
      tier: 2,
      canAutoSend: false,
      requiresApproval: true,
      reason: 'Policy evaluation failed — defaulting to approval required',
      conditions: ['evaluation_error'],
    };
  }
}
