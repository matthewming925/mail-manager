import type { EmailProviderClient, DedupResult } from './types.js';

export class DedupChecker {
  private seenMessageIds = new Map<string, Date>();
  private readonly maxAgeMs: number;

  constructor(maxAgeHours = 24 * 7) {
    // Keep dedup entries for 7 days by default
    this.maxAgeMs = maxAgeHours * 60 * 60 * 1000;
    setInterval(() => this.cleanup(), 60 * 60 * 1000); // Cleanup every hour
  }

  check(provider: string, providerMessageId: string): DedupResult {
    const key = `${provider}:${providerMessageId}`;
    const existing = this.seenMessageIds.get(key);

    if (existing && Date.now() - existing.getTime() < this.maxAgeMs) {
      return { isDuplicate: true, existingMessageId: providerMessageId };
    }

    this.seenMessageIds.set(key, new Date());
    return { isDuplicate: false };
  }

  private cleanup(): void {
    const now = Date.now();
    for (const [key, date] of this.seenMessageIds.entries()) {
      if (now - date.getTime() > this.maxAgeMs) {
        this.seenMessageIds.delete(key);
      }
    }
  }
}

export { type EmailProviderClient, type EmailMessage, type OutboundEmailDraft, type SentMessage } from './types.js';
export { GmailClient } from './gmail.js';
export { OutlookClient } from './outlook.js';
