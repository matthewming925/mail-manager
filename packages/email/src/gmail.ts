import { google, gmail_v1 } from 'googleapis';
import type {
  EmailProviderClient,
  ListEmailsOptions,
  ListEmailsResult,
  EmailMessage,
  ProviderEmail,
  OutboundEmailDraft,
  SentMessage,
  MessageListPage,
} from './types.js';
import type { EmailProvider } from './types.js';

export class GmailClient implements EmailProviderClient {
  readonly provider: EmailProvider = 'GMAIL' as EmailProvider;

  private oauth2Client: import('google-auth-library').OAuth2;
  private accessToken: string | null = null;
  private tokenExpiry: Date | null = null;

  constructor(
    private readonly clientId: string,
    private readonly clientSecret: string,
    private readonly redirectUri: string,
    private readonly getStoredTokens: () => Promise<{
      accessToken: string;
      refreshToken: string;
      expiryDate: number;
    }>,
    private readonly onTokenUpdate: (tokens: {
      access_token: string;
      refresh_token?: string;
      expiry_date: number;
    }) => Promise<void>,
  ) {
    this.oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
  }

  async authenticate(): Promise<void> {
    const tokens = await this.getStoredTokens();
    this.oauth2Client.setCredentials({
      access_token: tokens.accessToken,
      refresh_token: tokens.refreshToken,
      expiry_date: tokens.expiryDate,
    });
    this.accessToken = tokens.accessToken;
    this.tokenExpiry = new Date(tokens.expiryDate);
  }

  async refreshAccessToken(): Promise<string> {
    const { credentials } = await this.oauth2Client.refreshAccessToken();
    const newAccessToken = credentials.access_token!;
    this.accessToken = newAccessToken;
    this.tokenExpiry = credentials.expiry_date
      ? new Date(credentials.expiry_date)
      : new Date(Date.now() + 3600 * 1000);

    if (credentials.refresh_token) {
      await this.onTokenUpdate({
        access_token: newAccessToken,
        refresh_token: credentials.refresh_token,
        expiry_date: this.tokenExpiry.getTime(),
      });
    }

    return newAccessToken;
  }

  private async gmail(): Promise<gmail_v1.Gmail> {
    if (!this.accessToken || (this.tokenExpiry && this.tokenExpiry.getTime() <= Date.now() + 60000)) {
      await this.refreshAccessToken();
    }
    this.oauth2Client.setCredentials({ access_token: this.accessToken });
    return google.gmail({ version: 'v1', auth: this.oauth2Client });
  }

  private async ensureAuth(): Promise<void> {
    if (!this.accessToken) {
      await this.authenticate();
    }
  }

  async listEmails(opts: ListEmailsOptions): Promise<ListEmailsResult> {
    await this.ensureAuth();
    const gmail = await this.gmail();

    const queryParts: string[] = [];
    if (opts.after) queryParts.push(`after:${Math.floor(opts.after.getTime() / 1000)}`);
    if (opts.before) queryParts.push(`before:${Math.floor(opts.before.getTime() / 1000)}`);
    if (opts.labelIds?.length) queryParts.push(`label:${opts.labelIds.join(' label:')}`);

    const response = await gmail.users.messages.list({
      userId: 'me',
      q: queryParts.join(' '),
      maxResults: opts.pageSize ?? 50,
      pageToken: opts.pageToken,
    });

    const messages: ProviderEmail[] = [];
    if (response.data.messages) {
      const detailed = await Promise.all(
        response.data.messages.map((m) =>
          gmail.users.messages.get({ userId: 'me', id: m.id!, format: 'metadata', metadataHeaders: ['From', 'To', 'Subject', 'Date'] }),
        ),
      );

      for (const msg of detailed) {
        const headers = msg.data.payload?.headers ?? [];
        const getHeader = (name: string) => headers.find((h) => h.name === name)?.value ?? '';
        const internalDate = parseInt(msg.data.internalDate ?? '0', 10);

        messages.push({
          id: msg.data.id!,
          threadId: msg.data.threadId ?? undefined,
          subject: getHeader('Subject'),
          snippet: msg.data.snippet ?? '',
          from: getHeader('From'),
          to: getHeader('To').split(',').map((s: string) => s.trim()).filter(Boolean),
          date: new Date(internalDate),
          labels: msg.data.labelIds ?? [],
          isRead: !msg.data.labelIds?.includes('UNREAD'),
          bodyText: undefined,
          bodyHtml: undefined,
        });
      }
    }

    return {
      messages,
      nextPageToken: response.data.nextPageToken ?? undefined,
      hasMore: !!response.data.nextPageToken,
    };
  }

  async getEmail(messageId: string): Promise<EmailMessage> {
    await this.ensureAuth();
    const gmail = await this.gmail();

    const msg = await gmail.users.messages.get({
      userId: 'me',
      id: messageId,
      format: 'full',
    });

    const headers = msg.data.payload?.headers ?? [];
    const getHeader = (name: string) => headers.find((h) => h.name === name)?.value ?? '';
    const internalDate = parseInt(msg.data.internalDate ?? '0', 10);

    let bodyText: string | undefined;
    let bodyHtml: string | undefined;
    let attachments: { id: string; filename: string; mimeType: string; size: number }[] = [];

    const parts = msg.data.payload?.parts ?? [];
    for (const part of parts) {
      if (part.body?.data) {
        const decoded = Buffer.from(part.body.data, 'base64').toString('utf-8');
        if (part.mimeType === 'text/plain') bodyText = decoded;
        else if (part.mimeType === 'text/html') bodyHtml = decoded;
      }
      if (part.parts) {
        for (const subPart of part.parts) {
          if (subPart.body?.data && subPart.mimeType === 'text/plain') {
            bodyText = Buffer.from(subPart.body.data, 'base64').toString('utf-8');
          } else if (subPart.body?.data && subPart.mimeType === 'text/html') {
            bodyHtml = Buffer.from(subPart.body.data, 'base64').toString('utf-8');
          }
        }
      }
      if (part.filename && part.body?.attachmentId) {
        attachments.push({
          id: part.body.attachmentId!,
          filename: part.filename!,
          mimeType: part.mimeType!,
          size: parseInt(part.body.size ?? '0', 10),
        });
      }
    }

    const fromRaw = getHeader('From');
    const fromMatch = fromRaw.match(/^(.+)?\s*<(.+)>$/);
    const fromName = fromMatch?.[1]?.trim();
    const fromEmail = fromMatch?.[2] ?? fromRaw;

    return {
      id: msg.data.id!,
      threadId: msg.data.threadId ?? undefined,
      subject: getHeader('Subject'),
      snippet: msg.data.snippet ?? '',
      from: { name: fromName ?? undefined, email: fromEmail },
      to: getHeader('To').split(',').map((s: string) => s.trim()).filter(Boolean),
      cc: getHeader('Cc') ? getHeader('Cc').split(',').map((s: string) => s.trim()).filter(Boolean) : undefined,
      date: new Date(internalDate),
      labels: msg.data.labelIds ?? [],
      isRead: !msg.data.labelIds?.includes('UNREAD'),
      bodyText,
      bodyHtml,
      hasAttachments: attachments.length > 0,
      attachments: attachments.length > 0 ? attachments : undefined,
    };
  }

  async sendEmail(draft: OutboundEmailDraft): Promise<SentMessage> {
    await this.ensureAuth();
    const gmail = await this.gmail();

    const rawMessage = this.buildMimeMessage(draft);
    const encoded = Buffer.from(rawMessage).toString('base64url');

    const sent = await gmail.users.messages.send({
      userId: 'me',
      requestBody: { raw: encoded },
    });

    return {
      id: sent.data.id!,
      threadId: sent.data.threadId ?? undefined,
      date: new Date(),
      recipients: draft.to,
    };
  }

  private buildMimeMessage(draft: OutboundEmailDraft): string {
    const lines: string[] = [];
    lines.push(`To: ${draft.to.join(', ')}`);
    if (draft.cc?.length) lines.push(`Cc: ${draft.cc.join(', ')}`);
    lines.push(`Subject: ${draft.subject}`);
    lines.push('Content-Type: text/html; charset=utf-8');
    lines.push('');
    if (draft.bodyHtml) lines.push(draft.bodyHtml);
    else if (draft.bodyText) lines.push(draft.bodyText);
    return lines.join('\r\n');
  }

  async watch(webhookUrl: string): Promise<string> {
    await this.ensureAuth();
    const gmail = await this.gmail();

    // Gmail watch pushes to Pub/Sub - we'd need a Pub/Sub setup
    // For now, return a subscription ID representing the watch
    const response = await gmail.users.stopWatch({ userId: 'me' });

    // Note: Real implementation would need Google Cloud Pub/Sub
    // This returns a watch expiration timestamp as subscription ID
    return `gmail_watch_${Date.now()}`;
  }

  async stopWatch(subscriptionId: string): Promise<void> {
    await this.ensureAuth();
    const gmail = await this.gmail();
    await gmail.users.stop({ userId: 'me' });
  }

  async listMessages(pageToken?: string): Promise<MessageListPage> {
    return this.listEmails({ accountId: '', pageToken, pageSize: 50 });
  }
}