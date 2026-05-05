import { Client } from '@microsoft/microsoft-graph-client';
import type {
  CalendarProviderClient,
  CalendarEventInput,
  CalendarEvent,
  TimeRange,
  AvailabilitySlot,
} from './types.js';
import type { CalendarProvider } from './types.js';

export class MicrosoftCalendarClient implements CalendarProviderClient {
  readonly provider: CalendarProvider = 'MICROSOFT' as CalendarProvider;

  private accessToken: string | null = null;
  private tokenExpiry: Date | null = null;
  private graphClient: Client | null = null;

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
    this.graphClient = Client.init({
      authProvider: (done) => done(null, this.accessToken!),
    });
  }

  async refreshAccessToken(): Promise<string> {
    const tokens = await this.getStoredTokens();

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

    if (this.graphClient) {
      this.graphClient = Client.init({
        authProvider: (done) => done(null, this.accessToken!),
      });
    }

    return data.access_token;
  }

  private async ensureClient(): Promise<Client> {
    if (!this.accessToken || (this.tokenExpiry && this.tokenExpiry.getTime() <= Date.now() + 60000)) {
      await this.refreshAccessToken();
    }
    if (!this.graphClient) {
      this.graphClient = Client.init({
        authProvider: (done) => done(null, this.accessToken!),
      });
    }
    return this.graphClient;
  }

  async createEvent(_accountId: string, event: CalendarEventInput): Promise<CalendarEvent> {
    const client = await this.ensureClient();

    const eventPayload: Record<string, unknown> = {
      subject: event.title,
      body: {
        contentType: 'HTML',
        content: event.description ?? '',
      },
      location: event.location ? { displayName: event.location } : undefined,
      start: {
        dateTime: event.startTime.toISOString(),
        timeZone: event.timezone,
      },
      end: {
        dateTime: event.endTime.toISOString(),
        timeZone: event.timezone,
      },
      attendees: event.attendees?.map((a) => ({
        emailAddress: { address: a.email, name: a.name },
        type: 'required',
      })),
      isOnlineMeeting: !!event.meetingLink,
      onlineMeetingProvider: event.meetingLink ? 'teamsForBusiness' : undefined,
    };

    const created = await client.api('/me/events').post(eventPayload);

    return this.mapEvent(created);
  }

  async updateEvent(
    _accountId: string,
    eventId: string,
    event: CalendarEventInput,
  ): Promise<CalendarEvent> {
    const client = await this.ensureClient();

    const eventPayload: Record<string, unknown> = {
      subject: event.title,
      body: {
        contentType: 'HTML',
        content: event.description ?? '',
      },
      location: event.location ? { displayName: event.location } : undefined,
      start: {
        dateTime: event.startTime.toISOString(),
        timeZone: event.timezone,
      },
      end: {
        dateTime: event.endTime.toISOString(),
        timeZone: event.timezone,
      },
      attendees: event.attendees?.map((a) => ({
        emailAddress: { address: a.email, name: a.name },
        type: 'required',
      })),
    };

    const updated = await client.api(`/me/events/${eventId}`).patch(eventPayload);

    return this.mapEvent(updated);
  }

  async deleteEvent(_accountId: string, eventId: string): Promise<void> {
    const client = await this.ensureClient();
    await client.api(`/me/events/${eventId}`).delete();
  }

  async getEvent(_accountId: string, eventId: string): Promise<CalendarEvent> {
    const client = await this.ensureClient();
    const event = await client.api(`/me/events/${eventId}`).get();
    return this.mapEvent(event);
  }

  async getAvailability(
    _accountId: string,
    timeRange: TimeRange,
    _attendeeEmails?: string[],
  ): Promise<AvailabilitySlot[]> {
    const client = await this.ensureClient();

    const response = await client
      .api('/me/calendar/calendarView')
      .query({
        startDateTime: timeRange.start.toISOString(),
        endDateTime: timeRange.end.toISOString(),
        $select: 'start,end,showAs',
      })
      .get();

    const busyPeriods = (response.value as Array<{ start: string; end: string; showAs: string }>).filter(
      (e) => e.showAs === 'busy' || e.showAs === 'tentative',
    );

    const slots: AvailabilitySlot[] = [];
    let current = timeRange.start.getTime();
    const intervalMs = 30 * 60 * 1000;

    while (current < timeRange.end.getTime()) {
      const slotEnd = Math.min(current + intervalMs, timeRange.end.getTime());
      const isBusy = busyPeriods.some(
        (busy) =>
          new Date(busy.start).getTime() < slotEnd && new Date(busy.end).getTime() > current,
      );

      slots.push({
        start: new Date(current),
        end: new Date(slotEnd),
        available: !isBusy,
      });

      current = slotEnd;
    }

    return slots;
  }

  private mapEvent(e: Record<string, unknown>): CalendarEvent {
    return {
      id: (e.id as string) ?? '',
      providerEventId: (e.id as string) ?? '',
      title: (e.subject as string) ?? '',
      description: (e.body as { content?: string })?.content ?? undefined,
      location: (e.location as { displayName?: string })?.displayName ?? undefined,
      startTime: new Date((e.start as { dateTime?: string })?.dateTime ?? Date.now()),
      endTime: new Date((e.end as { dateTime?: string })?.dateTime ?? Date.now()),
      timezone: ((e.start as { timeZone?: string })?.timeZone ?? (e.originalStartTimeZone as string)) ?? 'UTC',
      attendees: ((e.attendees as Array<{ emailAddress: { address?: string; name?: string }; status?: { response?: string } }>) ?? []).map((a) => ({
        email: a.emailAddress?.address ?? '',
        name: a.emailAddress?.name ?? undefined,
        responseStatus: a.status?.response as 'accepted' | 'declined' | 'tentative' | 'needsAction' | undefined,
      })),
      meetingLink: (e.onlineMeeting as { joinUrl?: string })?.joinUrl ?? undefined,
      status: (e.showAs as 'confirmed' | 'cancelled' | 'tentative') ?? 'confirmed',
      createdAt: new Date((e.createdDateTime as string) ?? Date.now()),
      updatedAt: new Date((e.lastModifiedDateTime as string) ?? Date.now()),
    };
  }
}
