import { z } from 'zod';
import { createLogger } from '@mail-manager/shared';
import { ExtractionSchema } from '@mail-manager/schemas';

const logger = createLogger('extractor');

export interface ExtractorResult {
  emailType: string;
  confidence: number;
  rationale: string;
  candidateName: string | null;
  companyName: string | null;
  roleTitle: string | null;
  recruiterName: string | null;
  recruiterEmail: string | null;
  interviewRound: number | null;
  interviewType: string | null;
  proposedTimes: Array<{ rawText: string; normalizedStart: string | null; timezone: string | null }>;
  timezone: string | null;
  location: string | null;
  meetingLink: string | null;
  deadline: string | null;
  requestedDocuments: string[];
  responseUrgency: string | null;
  sentiment: string | null;
  actionRequired: boolean;
  flags: Record<string, boolean>;
  notes: string | null;
  rawOutput: unknown;
}

const MAX_RETRIES = 3;

export async function extractEntities(
  emailContent: {
    subject: string | null;
    bodyText: string | null;
    from: string;
  },
  llmCall: (prompt: string, schema: z.ZodType<unknown>) => Promise<unknown>,
  promptText: string,
): Promise<ExtractorResult> {
  const input = `Subject: ${emailContent.subject ?? '(no subject)'}\nFrom: ${emailContent.from}\nBody:\n${emailContent.bodyText ?? '(no body)'}`;

  let lastError: unknown;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const raw = await llmCall(promptText + '\n\n' + input, ExtractionSchema);
      const parsed = ExtractionSchema.parse(raw);

      logger.info({ emailType: parsed.emailType, confidence: parsed.confidence }, 'Extraction complete');

      return {
        emailType: parsed.emailType,
        confidence: parsed.confidence,
        rationale: parsed.rationale ?? '',
        candidateName: parsed.candidateName,
        companyName: parsed.companyName,
        roleTitle: parsed.roleTitle,
        recruiterName: parsed.recruiterName,
        recruiterEmail: parsed.recruiterEmail,
        interviewRound: parsed.interviewRound,
        interviewType: parsed.interviewType,
        proposedTimes: parsed.proposedTimes.map((t) => ({
          rawText: t.rawText,
          normalizedStart: t.normalizedStart ?? null,
          timezone: t.timezone ?? null,
        })),
        timezone: parsed.timezone,
        location: parsed.location,
        meetingLink: parsed.meetingLink,
        deadline: parsed.deadline,
        requestedDocuments: parsed.requestedDocuments,
        responseUrgency: parsed.responseUrgency ?? null,
        sentiment: parsed.sentiment ?? null,
        actionRequired: parsed.actionRequired,
        flags: parsed.flags as Record<string, boolean>,
        notes: parsed.notes ?? null,
        rawOutput: parsed,
      };
    } catch (err) {
      lastError = err;
      logger.warn({ attempt, error: err }, 'Extraction attempt failed');
    }
  }

  logger.error({ error: lastError }, 'All extraction attempts failed');
  return {
    emailType: 'UNKNOWN',
    confidence: 0,
    rationale: 'Extraction failed after retries',
    candidateName: null,
    companyName: null,
    roleTitle: null,
    recruiterName: null,
    recruiterEmail: null,
    interviewRound: null,
    interviewType: null,
    proposedTimes: [],
    timezone: null,
    location: null,
    meetingLink: null,
    deadline: null,
    requestedDocuments: [],
    responseUrgency: null,
    sentiment: null,
    actionRequired: false,
    flags: {},
    notes: null,
    rawOutput: null,
  };
}
