import { z } from 'zod';
import type { EmailProvider } from '@prisma/client';

export { type EmailProvider } from '@prisma/client';

// ============================================================================
// Email Provider Interface (shared across Gmail and Outlook)
// ============================================================================

export interface EmailProviderClient {
  readonly provider: EmailProvider;
  authenticate(): Promise<void>;
  refreshAccessToken(): Promise<string>;
  listEmails(opts: ListEmailsOptions): Promise<ListEmailsResult>;
  getEmail(messageId: string): Promise<EmailMessage>;
  sendEmail(draft: OutboundEmailDraft): Promise<SentMessage>;
  watch(webhookUrl: string): Promise<string>; // returns subscription ID
  stopWatch(subscriptionId: string): Promise<void>;
  listMessages(pageToken?: string): Promise<MessageListPage>;
}

export interface ListEmailsOptions {
  accountId: string;
  after?: Date;
  before?: Date;
  labelIds?: string[];
  pageSize?: number;
  pageToken?: string;
}

export interface ListEmailsResult {
  messages: ProviderEmail[];
  nextPageToken?: string;
  hasMore: boolean;
}

export interface ProviderEmail {
  id: string;
  threadId?: string;
  subject?: string;
  snippet?: string;
  from?: string;
  to: string[];
  date: Date;
  labels?: string[];
  isRead: boolean;
  bodyText?: string;
  bodyHtml?: string;
}

export interface EmailMessage {
  id: string;
  threadId?: string;
  subject?: string;
  snippet?: string;
  from: { name?: string; email: string };
  to: string[];
  cc?: string[];
  date: Date;
  labels?: string[];
  isRead: boolean;
  bodyText?: string;
  bodyHtml?: string;
  hasAttachments?: boolean;
  attachments?: Attachment[];
}

export interface Attachment {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  url?: string; // For downloading
}

export interface OutboundEmailDraft {
  to: string[];
  cc?: string[];
  subject: string;
  bodyHtml?: string;
  bodyText?: string;
  replyToMessageId?: string; // To thread reply
  threadId?: string; // Gmail thread ID
}

export interface SentMessage {
  id: string;
  threadId?: string;
  date: Date;
  recipients: string[];
}

export interface MessageListPage {
  messages: ProviderEmail[];
  nextPageToken?: string;
}

// ============================================================================
// Dedup Checking
// ============================================================================

export interface DedupResult {
  isDuplicate: boolean;
  existingMessageId?: string;
}

// ============================================================================
// Zod Schemas for Type Safety
// ============================================================================

export const ProviderEmailSchema: z.ZodType<ProviderEmail> = z.object({
  id: z.string(),
  threadId: z.string().optional(),
  subject: z.string().optional(),
  snippet: z.string().optional(),
  from: z.string().optional(),
  to: z.array(z.string()),
  date: z.date(),
  labels: z.array(z.string()).optional(),
  isRead: z.boolean(),
  bodyText: z.string().optional(),
  bodyHtml: z.string().optional(),
});

export const OutboundEmailDraftSchema = z.object({
  to: z.array(z.string().email()),
  cc: z.array(z.string().email()).optional(),
  subject: z.string().min(1),
  bodyHtml: z.string().optional(),
  bodyText: z.string().optional(),
  replyToMessageId: z.string().optional(),
  threadId: z.string().optional(),
});

// ============================================================================
// Email Account Credential Management
// ============================================================================

export interface StoredCredential {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
  clientId: string;
  clientSecret: string;
}

export interface Encryptor {
  encrypt(plaintext: string): Promise<string>;
  decrypt(ciphertext: string): Promise<string>;
}