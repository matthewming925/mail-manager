import { Client, type GraphRequestCallback } from '@microsoft/microsoft-graph-client';
import { type EmailProvider } from './types.js';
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

export class OutlookClient implements EmailProviderClient {
  readonly provider: EmailProvider = 'OUTLOOK' as EmailProvider;

  private accessToken: string | null = null;
  private tokenExpiry: Date | null = null;
  private client: Client | null = null;

  constructor(
    private readonly clientId: string,
    private readonly clientSecret: string,
    private readonly tenantId: string,
    private readonly redirectUri: string,
    private readonly getStoredTokens: () => Promise<{
      accessToken: string;
      refreshToken: string;
      expiresAt: number;
    }>,
    private readonly onTokenUpdate: (tokens: {
      access_token: string;
      refresh_token?: string;
      expires_in: number;
    }) => Promise<void>,
  ) {}

  async authenticate(): Promise<void> {
    const tokens = await this.getStoredTokens();
    this.accessToken = tokens.accessToken;
    this.tokenExpiry = new Date(tokens.expiresAt);
    this.client = Client.init({
      authProvider: (done) => {
        done(null, this.accessToken!);
      },
    });
  }

  async refreshAccessToken(): Promise<string> {
    const { getStoredTokens } = this;
    const tokens = await getStoredTokens();

    const params = new URLSearchParams({
      client_id: this.clientId,
      client_secret: this.clientSecret,
      grant_type: 'refresh_token',
      refresh_token: tokens.refreshToken,
      scope: 'https://graph.microsoft.com/Mail.ReadWrite https://graph.microsoft.com/Calendars.ReadWrite',
    });

    const response = await fetch(`https://login.microsoftonline.com/${this.tenantId}/oauth2/v2.0/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });

    if (!response.ok) {
      throw new Error(`Failed to refresh token: ${response.statusText}`);
    }

    const data = (await response.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in: number;
    };

    this.accessToken = data.access_token;
    this.tokenExpiry = new Date(Date.now() + data.expires_in * 1000);

    await this.onTokenUpdate({
      access_token: data.access_token,
      refresh_token: data.refresh_token ?? tokens.refreshToken,
      expires_in: data.expires_in,
    });

    if (this.client) {
      this.client = Client.init({
        authProvider: (done) => done(null, this.accessToken!),
      });
    }

    return data.access_token;
  }

  private async ensureClient(): Promise<Client> {
    if (!this.accessToken || (this.tokenExpiry && this.tokenExpiry.getTime() <= Date.now() + 60000)) {
      await this.refreshAccessToken();
    }
    if (!this.client) {
      this.client = Client.init({
        authProvider: (done) => done(null, this.accessToken!),
      });
    }
    return this.client;
  }

  async listEmails(opts: ListEmailsOptions): Promise<ListEmailsResult> {
    const client = await this.ensureClient();

    const filterParts: string[] = [];
    if (opts.after) filterParts.push(`receivedDateTime ge ${opts.after.toISOString()}`);
    if (opts.before) filterParts.push(`receivedDateTime le ${opts.before.toISOString()}`);

    const query: Record<string, string> = {
      $top: String(opts.pageSize ?? 50),
      $select: 'id,conversationId,subject,bodyPreview,from,toRecipients,receivedDateTime,isRead,hasAttachments',
      $orderby: 'receivedDateTime desc',
    };

    if (filterParts.length) query['$filter'] = filterParts.join(' and ');
    if (opts.pageToken) query['$skipToken'] = opts.pageToken;

    const response = await client
      .api('/me/messages')
      .query(query)
      .get();

    const messages: ProviderEmail[] = (response.value as Array<{
      id: string;
      conversationId?: string;
      subject?: string;
      bodyPreview?: string;
      from: { name?: string; emailAddress?: { name?: string; address?: string } };
      toRecipients: Array<{ emailAddress: { name?: string; address?: string } }>;
      receivedDateTime: string;
      isRead: boolean;
    }>).map((msg) => ({
      id: msg.id,
      threadId: msg.conversationId,
      subject: msg.subject,
      snippet: msg.bodyPreview,
      from: msg.from?.emailAddress ? `${msg.from.emailAddress.name ?? ''} <${msg.from.emailAddress.address}>` : '',
      to: msg.toRecipients.map((r) => r.emailAddress.address ?? ''),
      date: new Date(msg.receivedDateTime),
      labels: [], // Outlook uses categories, not labels
      isRead: msg.isRead,
      bodyText: msg.bodyPreview,
      bodyHtml: undefined,
    }));

    return {
      messages,
      nextPageToken: response['@odata.nextLink'] ? encodeURIComponent(response['@odata.nextLink']) : undefined,
      hasMore: !!response['@odata.nextLink'],
    };
  }

  async getEmail(messageId: string): Promise<EmailMessage> {
    const client = await this.ensureClient();

    const msg = await client
      .api(`/me/messages/${messageId}`)
      .select('id,conversationId,subject,body,from,toRecipients,ccRecipients,receivedDateTime,isRead,hasAttachments,attachments')
      .get();

    const fromAddr = msg.from?.emailAddress;
    return {
      id: msg.id,
      threadId: msg.conversationId,
      subject: msg.subject,
      snippet: msg.body?.preview,
      from: {
        name: fromAddr?.name ?? undefined,
        email: fromAddr?.address ?? '',
      },
      to: msg.toRecipients.map((r: { emailAddress: { address?: string } }) => r.emailAddress.address ?? ''),
      cc: msg.ccRecipients?.map((r: { emailAddress: { address?: string } }) => r.emailAddress.address ?? ''),
      date: new Date(msg.receivedDateTime),
      labels: [], // Outlook categories
      isRead: msg.isRead,
      bodyText: msg.body?.contentType === 'text' ? msg.body?.content : undefined,
      bodyHtml: msg.body?.contentType === 'HTML' ? msg.body?.content : undefined,
      hasAttachments: msg.hasAttachments,
      attachments: undefined, // Fetch separately if needed
    };
  }

  async sendEmail(draft: OutboundEmailDraft): Promise<SentMessage> {
    const client = await this.ensureClient();

    const sendPayload: Record<string, unknown> = {
      message: {
        toRecipients: draft.to.map((email) => ({
          emailAddress: { address: email },
        })),
        ccRecipients: draft.cc?.map((email) => ({
          emailAddress: { address: email },
        })),
        subject: draft.subject,
        body: {
          contentType: draft.bodyHtml ? 'HTML' : 'Text',
          content: draft.bodyHtml ?? draft.bodyText ?? '',
        },
        threadId: draft.threadId,
        inReplyTo: draft.replyToMessageId,
      },
      saveToSentItems: true,
    };

    await client.api('/me/sendMail').post(sendPayload);

    return {
      id: `outlook_sent_${Date.now()}`,
      threadId: draft.threadId,
      date: new Date(),
      recipients: draft.to,
    };
  }

  async watch(_webhookUrl: string): Promise<string> {
    // Outlook uses Graph webhooks - requires Azure AD app registration with subscription permissions
    // For now, implement polling fallback
    return `outlook_watch_${Date.now()}`;
  }

  async stopWatch(subscriptionId: string): Promise<void> {
    const client = await this.ensureClient();
    await client.api(`/me/subscriptions/${subscriptionId}`).delete();
  }

  async listMessages(pageToken?: string): Promise<MessageListPage> {
    return this.listEmails({ accountId: '', pageToken, pageSize: 50 });
  }
}