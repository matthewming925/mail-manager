import type { EmailProvider } from '@prisma/client';

// ============================================================================
// Temporal Workflow: Email Processing
// Handles: ingest -> classify -> extract -> policy -> approval/send -> calendar
// ============================================================================

export interface EmailWorkflowInput {
  messageId: string;
  accountId: string;
  provider: EmailProvider;
  providerMessageId: string;
  traceId: string;
}

export interface EmailWorkflowResult {
  success: boolean;
  emailType?: string;
  confidence?: number;
  policyTier?: number;
  draftId?: string;
  approvalId?: string;
  calendarEventId?: string;
  error?: string;
}

// Note: This is the workflow definition interface.
// In production, this would be compiled with tsconfig.build.json and run in a
// Temporal worker. The actual workflow code runs in a Temporal isolate.

export async function emailWorkflow(input: EmailWorkflowInput): Promise<EmailWorkflowResult> {
  // This is a placeholder that demonstrates the workflow shape.
  // The actual implementation runs in Temporal workers which load the
  // compiled workflow code.
  //
  // Key Temporal patterns used:
  // - Activities for side effects (email send, calendar create)
  // - Signals for human approval interrupts
  // - Queries for workflow state inspection
  // - Continue-as-new for long-running workflows
  return {
    success: false,
    error: 'Workflow runs in Temporal worker — this is the interface definition',
  };
}

// Activity interface definitions (implemented in worker activities)
export interface EmailActivities {
  fetchEmail(accountId: string, providerMessageId: string): Promise<Record<string, unknown>>;
  classifyEmail(message: Record<string, unknown>, traceId: string): Promise<Record<string, unknown>>;
  extractEntities(message: Record<string, unknown>, traceId: string): Promise<Record<string, unknown>>;
  evaluatePolicy(extraction: Record<string, unknown>, message: Record<string, unknown>): Promise<Record<string, unknown>>;
  createApproval(input: Record<string, unknown>): Promise<string>;
  generateDraft(extraction: Record<string, unknown>, message: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendEmail(draftId: string, accountId: string): Promise<string>;
  createCalendarEvent(applicationId: string, event: Record<string, unknown>): Promise<string>;
  logAuditEvent(event: Record<string, unknown>): Promise<void>;
}
