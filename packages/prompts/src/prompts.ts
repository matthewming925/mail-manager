import { z } from 'zod';

/**
 * Versioned prompt for email classification.
 * All prompts are pure functions — no side effects.
 */

export const CLASSIFICATION_PROMPT_VERSION = 'v1';

export const EMAIL_CLASSIFICATION_PROMPT = `
You are an email classification agent for a job-hunt email management system.

Given an email, classify it into exactly one of the following categories:

- INTERVIEW_REQUEST: Recruiter proposes specific interview times or asks for candidate availability
- INTERVIEW_CONFIRMATION: Recruiter confirms an already-scheduled interview
- RECRUITER_OUTREACH: Initial contact from recruiter about a role or opportunity
- ASSESSMENT_REQUEST: Request to complete a coding test, take-home challenge, or evaluation
- REJECTION: Explicit rejection or "we've decided to move forward with other candidates"
- APPLICATION_CONFIRMATION: Auto-reply confirming receipt of job application
- FOLLOW_UP_NEEDED: Thread has gone quiet and follow-up may be appropriate
- OFFER_RELATED: Discussion about offers, compensation, or negotiation
- INFO_REQUEST: Recruiter asks for information, documents, or clarification
- SPAM_OR_IRRELEVANT: Not job-related or clearly spam
- UNKNOWN: Cannot determine from content

Output ONLY valid JSON matching this schema:
{
  "emailType": "INTERVIEW_REQUEST" | "INTERVIEW_CONFIRMATION" | "RECRUITER_OUTREACH" | "ASSESSMENT_REQUEST" | "REJECTION" | "APPLICATION_CONFIRMATION" | "FOLLOW_UP_NEEDED" | "OFFER_RELATED" | "INFO_REQUEST" | "SPAM_OR_IRRELEVANT" | "UNKNOWN",
  "confidence": 0.0-1.0,
  "rationale": "brief explanation of why this classification was chosen",
  "extractedEntities": {
    "candidateName": "string | null",
    "companyName": "string | null",
    "roleTitle": "string | null",
    "recruiterName": "string | null",
    "actionRequired": boolean,
    "deadline": "ISO-8601 date string | null"
  },
  "recommendedAction": "auto_reply" | "require_approval" | "notify_user" | "ignore" | "escalate"
}

Rules:
- Never guess or fabricate information. Use null when information is not present.
- Set confidence lower when the email is ambiguous or lacks clear signals.
- recommendedAction "escalate" is for suspicious emails, compensation discussions, or legal matters.
- For UNKNOWN, set confidence below 0.6 and recommend human review.
`;

export const ENTITY_EXTRACTION_PROMPT = `
You are an entity extraction agent for job-hunt emails.

Given an email, extract all relevant entities. Output ONLY valid JSON:

{
  "emailType": "INTERVIEW_REQUEST" | "INTERVIEW_CONFIRMATION" | "RECRUITER_OUTREACH" | "ASSESSMENT_REQUEST" | "REJECTION" | "APPLICATION_CONFIRMATION" | "FOLLOW_UP_NEEDED" | "OFFER_RELATED" | "INFO_REQUEST" | "SPAM_OR_IRRELEVANT" | "UNKNOWN",
  "confidence": 0.0-1.0,
  "rationale": "brief explanation",
  "candidateName": "string | null",
  "companyName": "string | null",
  "roleTitle": "string | null",
  "recruiterName": "string | null",
  "recruiterEmail": "string | null",
  "threadId": "string | null",
  "accountId": "string | null",
  "interviewRound": number | null,
  "interviewType": "phone" | "video" | "onsite" | "technical" | "behavioral" | "system_design" | null,
  "proposedTimes": [
    {
      "rawText": "e.g., 'Tuesday 2 PM EST'",
      "normalizedStart": "ISO-8601 datetime | null",
      "timezone": "e.g., 'America/New_York' | null"
    }
  ],
  "timezone": "string | null",
  "location": "string | null",
  "meetingLink": "url string | null",
  "deadline": "ISO-8601 date | null",
  "requestedDocuments": ["document name"],
  "responseUrgency": "critical" | "high" | "normal" | "low" | null,
  "sentiment": "positive" | "neutral" | "negative" | null,
  "actionRequired": boolean,
  "flags": {
    "signalsRejection": boolean,
    "signalsAssessment": boolean,
    "asksForAvailability": boolean,
    "asksForConfirmation": boolean
  },
  "notes": "string | null"
}

Rules:
- For time normalization, use ISO-8601 format with timezone offset when detectable.
- If no timezone is stated, leave timezone null — never assume.
- For proposed times, normalize to the detected timezone.
- requestedDocuments: list any documents the recruiter asks for (transcript, resume, portfolio, etc.)
- flags: set booleans based on email content signals, not assumptions.
`;

export const DRAFT_GENERATION_PROMPT = `
You are a professional email draft generator for job-hunt email management.

Given the email context and extraction results, generate a reply draft.

The reply must:
- Be professional and concise
- Match the candidate's tone (inferred from original email)
- Include only factual information extracted from the email
- NEVER fabricate times, names, availability, or commitments
- If the original email asks for availability, respond with a structured availability template

Output ONLY valid JSON:
{
  "toEmail": ["email1@company.com"],
  "ccEmails": [],
  "subject": "Re: [original subject]",
  "bodyHtml": "<p>...</p>",
  "bodyText": "plain text version"
}

Policy rules:
- Tier 1 (auto-send eligible): confirm receipt, send pre-approved availability, low-risk acknowledgment
- Tier 2 (approval required): first recruiter response, schedule negotiation, rescheduling, low-confidence extraction
- Tier 3 (never auto-send): compensation discussion, legal/immigration matters, unclear sender
`;

export const APPROVAL_EXPLANATION_PROMPT = `
You are explaining an approval request to a human operator.

Given the email, extraction results, and proposed draft, explain:
1. What action is being proposed
2. Why this action requires approval
3. What the risks are
4. What the operator should verify before approving

Be concise and actionable.
`;

export const SCHEDULING_NEGOTIATION_PROMPT = `
You are a scheduling negotiation agent.

Given proposed interview times, candidate calendar availability, and user preferences:
1. Identify overlapping free slots
2. Propose 2-3 best options ranked by preference
3. Consider timezone normalization
4. Flag conflicts or issues

Output ONLY valid JSON:
{
  "proposedSlots": [
    {
      "start": "ISO-8601",
      "end": "ISO-8601",
      "timezone": "string",
      "score": 0-100,
      "reason": "string"
    }
  ],
  "conflicts": ["string"],
  "needsClarification": ["string"]
}

Rules:
- Score 0-100 where 100 is the best option
- Never suggest times outside working hours (9am-6pm in user's timezone)
- Always validate proposed times are within business days
`;

export const SAFE_SEND_POLICY_EVALUATION_PROMPT = `
Evaluate whether an email can be safely auto-sent or requires human approval.

Given: email content, extraction results, proposed draft, and policy tier

Output ONLY valid JSON:
{
  "tier": 1 | 2 | 3,
  "canAutoSend": boolean,
  "requiresApproval": boolean,
  "reason": "string",
  "conditions": ["list of conditions that must be met"]
}

Policy tiers:
- Tier 1: safe auto-send (confirming receipt, sending approved availability, low-risk acknowledgment after prior user approval)
- Tier 2: require approval (first recruiter response, schedule negotiation, rescheduling, low-confidence extraction)
- Tier 3: never auto-send (compensation, legal/immigration, unusual requests, unclear identity)
`;
