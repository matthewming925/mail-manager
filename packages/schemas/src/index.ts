import { z } from 'zod';
import { EmailClassification } from '@prisma/client';

// ============================================================================
// Email Classification Schema
// ============================================================================

export const EmailClassificationSchema = z.enum([
  'INTERVIEW_REQUEST',
  'INTERVIEW_CONFIRMATION',
  'RECRUITER_OUTREACH',
  'ASSESSMENT_REQUEST',
  'REJECTION',
  'APPLICATION_CONFIRMATION',
  'FOLLOW_UP_NEEDED',
  'OFFER_RELATED',
  'INFO_REQUEST',
  'SPAM_OR_IRRELEVANT',
  'UNKNOWN',
]);

export const ProposedTimeSchema = z.object({
  rawText: z.string(),
  normalizedStart: z.string().datetime().nullable(),
  timezone: z.string().nullable(),
});

export const ExtractionSchema = z.object({
  emailType: EmailClassificationSchema,
  confidence: z.number().min(0).max(1),
  rationale: z.string().nullable(),
  candidateName: z.string().nullable(),
  companyName: z.string().nullable(),
  roleTitle: z.string().nullable(),
  recruiterName: z.string().nullable(),
  recruiterEmail: z.string().email().nullable(),
  threadId: z.string().nullable(),
  accountId: z.string().nullable(),
  interviewRound: z.number().int().positive().nullable(),
  interviewType: z.string().nullable(),
  proposedTimes: z.array(ProposedTimeSchema).default([]),
  timezone: z.string().nullable(),
  location: z.string().nullable(),
  meetingLink: z.string().url().nullable(),
  deadline: z.string().datetime().nullable(),
  requestedDocuments: z.array(z.string()).default([]),
  responseUrgency: z.enum(['critical', 'high', 'normal', 'low']).nullable(),
  sentiment: z.enum(['positive', 'neutral', 'negative']).nullable(),
  actionRequired: z.boolean().default(false),
  flags: z
    .object({
      signalsRejection: z.boolean().optional(),
      signalsAssessment: z.boolean().optional(),
      asksForAvailability: z.boolean().optional(),
      asksForConfirmation: z.boolean().optional(),
    })
    .default({}),
  notes: z.string().nullable().optional(),
});

export type ExtractionInput = z.infer<typeof ExtractionSchema>;

// ============================================================================
// Draft Reply Schema
// ============================================================================

export const DraftReplySchema = z.object({
  toEmail: z.array(z.string().email()),
  ccEmails: z.array(z.string().email()).default([]),
  subject: z.string().min(1),
  bodyHtml: z.string().nullable(),
  bodyText: z.string().nullable(),
  policyTier: z.enum([1, 2, 3]),
});

export type DraftReplyInput = z.infer<typeof DraftReplySchema>;

// ============================================================================
// Approval Schema
// ============================================================================

export const ApprovalActionSchema = z.enum([
  'SEND_DRAFT',
  'RESCHEDULE',
  'ADD_CALENDAR',
  'CUSTOM_REPLY',
  'MARK_AS_IRRELEVANT',
  'ESCALATE',
]);

export const ApprovalDecisionSchema = z.object({
  approved: z.boolean(),
  decision: z.string().nullable(),
  modifiedDraft: DraftReplySchema.partial().optional(),
});

export type ApprovalDecisionInput = z.infer<typeof ApprovalDecisionSchema>;

// ============================================================================
// Classification Output Schema
// ============================================================================

export const ClassificationOutputSchema = z.object({
  emailType: EmailClassificationSchema,
  confidence: z.number().min(0).max(1),
  rationale: z.string(),
  extractedEntities: z
    .object({
      candidateName: z.string().nullable().optional(),
      companyName: z.string().nullable().optional(),
      roleTitle: z.string().nullable().optional(),
      recruiterName: z.string().nullable().optional(),
      actionRequired: z.boolean().optional(),
      deadline: z.string().nullable().optional(),
    })
    .default({}),
  recommendedAction: z.enum([
    'auto_reply',
    'require_approval',
    'notify_user',
    'ignore',
    'escalate',
  ]),
});

export type ClassificationOutput = z.infer<typeof ClassificationOutputSchema>;

// ============================================================================
// Application State Machine
// ============================================================================

export const ApplicationStatusEnum = z.enum([
  'NEW',
  'APPLIED',
  'CONFIRMATION_RECEIVED',
  'RECRUITER_CONTACTED',
  'INTERVIEW_REQUESTED',
  'WAITING_USER_APPROVAL',
  'AVAILABILITY_SENT',
  'INTERVIEW_SCHEDULED',
  'RESCHEDULE_REQUESTED',
  'ASSESSMENT_PENDING',
  'REJECTED',
  'OFFER_STAGE',
  'CLOSED',
  'UNKNOWN',
]);

export const WorkflowStateEnum = z.enum([
  'RECEIVED',
  'CLASSIFIED',
  'EXTRACTED',
  'AWAITING_CLARIFICATION',
  'AWAITING_APPROVAL',
  'DRAFTING_REPLY',
  'READY_TO_SEND',
  'SENT',
  'CALENDAR_PENDING',
  'CALENDAR_BOOKED',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
]);

export type ApplicationStatus = z.infer<typeof ApplicationStatusEnum>;
export type WorkflowState = z.infer<typeof WorkflowStateEnum>;

// Valid state transitions for Application
export const ApplicationStateTransitions: Record<
  ApplicationStatusEnum.enum,
  ApplicationStatusEnum.enum[]
> = {
  NEW: ['APPLIED', 'CONFIRMATION_RECEIVED', 'RECRUITER_CONTACTED', 'UNKNOWN'],
  APPLIED: [
    'CONFIRMATION_RECEIVED',
    'RECRUITER_CONTACTED',
    'INTERVIEW_REQUESTED',
    'ASSESSMENT_PENDING',
    'REJECTED',
    'UNKNOWN',
  ],
  CONFIRMATION_RECEIVED: [
    'RECRUITER_CONTACTED',
    'INTERVIEW_REQUESTED',
    'REJECTED',
    'UNKNOWN',
  ],
  RECRUITER_CONTACTED: [
    'INTERVIEW_REQUESTED',
    'ASSESSMENT_PENDING',
    'REJECTED',
    'UNKNOWN',
  ],
  INTERVIEW_REQUESTED: [
    'WAITING_USER_APPROVAL',
    'AVAILABILITY_SENT',
    'INTERVIEW_SCHEDULED',
    'RESCHEDULE_REQUESTED',
    'REJECTED',
    'UNKNOWN',
  ],
  WAITING_USER_APPROVAL: [
    'AVAILABILITY_SENT',
    'INTERVIEW_SCHEDULED',
    'RESCHEDULE_REQUESTED',
    'REJECTED',
    'UNKNOWN',
  ],
  AVAILABILITY_SENT: [
    'INTERVIEW_SCHEDULED',
    'RESCHEDULE_REQUESTED',
    'REJECTED',
    'UNKNOWN',
  ],
  INTERVIEW_SCHEDULED: [
    'RESCHEDULE_REQUESTED',
    'ASSESSMENT_PENDING',
    'OFFER_STAGE',
    'REJECTED',
    'CLOSED',
    'UNKNOWN',
  ],
  RESCHEDULE_REQUESTED: [
    'WAITING_USER_APPROVAL',
    'AVAILABILITY_SENT',
    'INTERVIEW_SCHEDULED',
    'REJECTED',
    'UNKNOWN',
  ],
  ASSESSMENT_PENDING: [
    'INTERVIEW_SCHEDULED',
    'OFFER_STAGE',
    'REJECTED',
    'CLOSED',
    'UNKNOWN',
  ],
  REJECTED: ['CLOSED'],
  OFFER_STAGE: ['CLOSED', 'REJECTED'],
  CLOSED: [],
  UNKNOWN: [
    'NEW',
    'APPLIED',
    'CONFIRMATION_RECEIVED',
    'RECRUITER_CONTACTED',
    'INTERVIEW_REQUESTED',
    'REJECTED',
    'CLOSED',
  ],
};

// Valid state transitions for Workflow
export const WorkflowStateTransitions: Record<
  WorkflowStateEnum.enum,
  WorkflowStateEnum.enum[]
> = {
  RECEIVED: ['CLASSIFIED', 'FAILED'],
  CLASSIFIED: ['EXTRACTED', 'AWAITING_APPROVAL', 'FAILED'],
  EXTRACTED: ['AWAITING_APPROVAL', 'AWAITING_CLARIFICATION', 'DRAFTING_REPLY', 'FAILED'],
  AWAITING_CLARIFICATION: ['EXTRACTED', 'DRAFTING_REPLY', 'FAILED'],
  AWAITING_APPROVAL: ['DRAFTING_REPLY', 'READY_TO_SEND', 'FAILED', 'CANCELLED'],
  DRAFTING_REPLY: ['READY_TO_SEND', 'FAILED'],
  READY_TO_SEND: ['SENT', 'CALENDAR_PENDING', 'FAILED'],
  SENT: ['COMPLETED', 'CALENDAR_PENDING', 'FAILED'],
  CALENDAR_PENDING: ['CALENDAR_BOOKED', 'FAILED'],
  CALENDAR_BOOKED: ['COMPLETED', 'RESCHEDULE_REQUESTED', 'FAILED'],
  COMPLETED: [],
  FAILED: [],
  CANCELLED: [],
};

// ============================================================================
// Email Provider Interface Schema
// ============================================================================

export const EmailAccountSchema = z.object({
  id: z.string().uuid(),
  provider: z.enum(['GMAIL', 'OUTLOOK']),
  email: z.string().email(),
  displayName: z.string().nullable(),
  isActive: z.boolean(),
  lastSyncAt: z.string().datetime().nullable(),
});

export const EmailMessageInputSchema = z.object({
  providerMessageId: z.string(),
  fromName: z.string().nullable(),
  fromEmail: z.string().email(),
  toEmails: z.array(z.string().email()),
  ccEmails: z.array(z.string().email()).default([]),
  subject: z.string().nullable(),
  bodyHtml: z.string().nullable(),
  bodyText: z.string().nullable(),
  date: z.string().datetime(),
  labels: z.array(z.string()).default([]),
  isRead: z.boolean().default(false),
  isInbound: z.boolean(),
  providerThreadId: z.string().nullable(),
});

// ============================================================================
// Calendar Event Schema
// ============================================================================

export const CalendarEventSchema = z.object({
  title: z.string(),
  description: z.string().nullable(),
  location: z.string().nullable(),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  timezone: z.string(),
  attendees: z
    .array(
      z.object({
        email: z.string().email(),
        name: z.string().nullable(),
        responseStatus: z.enum(['accepted', 'declined', 'tentative', 'needsAction']).nullable(),
      }),
    )
    .default([]),
  meetingLink: z.string().url().nullable(),
});

export type CalendarEventInput = z.infer<typeof CalendarEventSchema>;

// ============================================================================
// Audit Event Schema
// ============================================================================

export const AuditEventSchema = z.object({
  eventType: z.string(),
  actor: z.enum(['agent', 'user', 'system']).nullable(),
  actorId: z.string().nullable(),
  targetType: z.string().nullable(),
  targetId: z.string().nullable(),
  payload: z.record(z.unknown()).default({}),
  promptVersion: z.string().nullable(),
  modelUsed: z.string().nullable(),
});

export type AuditEventInput = z.infer<typeof AuditEventSchema>;

// ============================================================================
// Policy Engine
// ============================================================================

export const PolicyTierSchema = z.enum([1, 2, 3]);

export const PolicyEvaluationSchema = z.object({
  tier: PolicyTierSchema,
  canAutoSend: z.boolean(),
  requiresApproval: z.boolean(),
  reason: z.string(),
  conditions: z.array(z.string()).default([]),
});

// Policy rules: return the tier this email/message combo falls into
export const policyRules = {
  // Tier 1: Safe auto-send allowed
  tier1: [
    'confirming_receipt',
    'sending_approved_availability',
    'low_risk_ack_after_prior_user_approval',
  ],
  // Tier 2: Draft first / require approval
  tier2: [
    'first_response_to_recruiter',
    'negotiating_schedule',
    'rescheduling',
    'replying_low_confidence_extraction',
  ],
  // Tier 3: Never auto-send
  tier3: [
    'compensation_discussion',
    'legal_immigration_sensitive',
    'unusual_recruiter_request',
    'unclear_identity_suspicious',
  ],
} as const;