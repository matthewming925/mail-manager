import { google, calendar_v3 } from 'googleapis';
import type {
  CalendarProviderClient,
  CalendarEventInput,
  CalendarEvent,
  TimeRange,
  AvailabilitySlot,
} from './types.js';
import type { CalendarProvider } from './types.js';

export class GoogleCalendarClient implements CalendarProviderClient {
  readonly provider: CalendarProvider = 'GOOGLE' as CalendarProvider;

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

    await this.onTokenUpdate({
      access_token: newAccessToken,
      refresh_token: credentials.refresh_token,
      expiry_date: this.tokenExpiry.getTime(),
    });

    return newAccessToken;
  }

  private async calendar(): Promise<calendar_v3.Calendar> {
    if (!this.accessToken || (this.tokenExpiry && this.tokenExpiry.getTime() <= Date.now() + 60000)) {
      await this.refreshAccessToken();
    }
    this.oauth2Client.setCredentials({ access_token: this.accessToken });
    return google.calendar({ version: 'v3', auth: this.oauth2Client });
  }

  private async ensureAuth(): Promise<void> {
    if (!this.accessToken) {
      await this.authenticate();
    }
  }

  async createEvent(_accountId: string, event: CalendarEventInput): Promise<CalendarEvent> {
    await this.ensureAuth();
    const cal = await this.calendar();

    const googleEvent: calendar_v3.Schema$Event = {
      summary: event.title,
      description: event.description,
      location: event.location,
      start: {
        dateTime: event.startTime.toISOString(),
        timeZone: event.timezone,
      },
      end: {
        dateTime: event.endTime.toISOString(),
        timeZone: event.timezone,
      },
      attendees: event.attendees?.map((a) => ({
        email: a.email,
        displayName: a.name,
      })),
      conferenceData: event.meetingLink
        ? {
            createRequest: {
              requestId: `mm_${Date.now()}`,
              conferenceSolutionKey: { type: 'hangoutsMeet' },
            },
          }
        : undefined,
      reminders: event.reminderMinutes
        ? {
            useDefault: false,
            overrides: [
              { method: 'email', minutes: event.reminderMinutes },
              { method: 'popup', minutes: event.reminderMinutes },
            ],
          }
        : undefined,
    };

    const created = await cal.events.insert({
      calendarId: 'primary',
      requestBody: googleEvent,
      conferenceDataVersion: event.meetingLink ? 1 : undefined,
      sendUpdates: 'all',
    });

    return this.mapEvent(created.data);
  }

  async updateEvent(
    _accountId: string,
    eventId: string,
    event: CalendarEventInput,
  ): Promise<CalendarEvent> {
    await this.ensureAuth();
    const cal = await this.calendar();

    const googleEvent: calendar_v3.Schema$Event = {
      summary: event.title,
      description: event.description,
      location: event.location,
      start: {
        dateTime: event.startTime.toISOString(),
        timeZone: event.timezone,
      },
      end: {
        dateTime: event.endTime.toISOString(),
        timeZone: event.timezone,
      },
      attendees: event.attendees?.map((a) => ({
        email: a.email,
        displayName: a.name,
      })),
    };

    const updated = await cal.events.update({
      calendarId: 'primary',
      eventId,
      requestBody: googleEvent,
      sendUpdates: 'all',
    });

    return this.mapEvent(updated.data);
  }

  async deleteEvent(_accountId: string, eventId: string): Promise<void> {
    await this.ensureAuth();
    const cal = await this.calendar();
    await cal.events.delete({ calendarId: 'primary', eventId, sendUpdates: 'all' });
  }

  async getEvent(_accountId: string, eventId: string): Promise<CalendarEvent> {
    await this.ensureAuth();
    const cal = await this.calendar();
    const event = await cal.events.get({ calendarId: 'primary', eventId });
    return this.mapEvent(event.data);
  }

  async getAvailability(
    _accountId: string,
    timeRange: TimeRange,
    _attendeeEmails?: string[],
  ): Promise<AvailabilitySlot[]> {
    await this.ensureAuth();
    const cal = await this.calendar();

    const response = await cal.freebusy.query({
      requestBody: {
        timeMin: timeRange.start.toISOString(),
        timeMax: timeRange.end.toISOString(),
        items: [{ id: 'primary' }],
      },
    });

    const busySlots = response.data.calendars?.primary?.busy ?? [];
    const slots: AvailabilitySlot[] = [];

    let current = timeRange.start.getTime();
    const intervalMs = 30 * 60 * 1000; // 30-minute slots

    while (current < timeRange.end.getTime()) {
      const slotEnd = Math.min(current + intervalMs, timeRange.end.getTime());
      const isBusy = busySlots.some(
        (busy) =>
          busy.start &&
          busy.end &&
          new Date(busy.start).getTime() < slotEnd &&
          new Date(busy.end).getTime() > current,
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

  private mapEvent(e: calendar_v3.Schema$Event): CalendarEvent {
    return {
      id: e.id ?? '',
      providerEventId: e.id ?? '',
      title: e.summary ?? '',
      description: e.description ?? undefined,
      location: e.location ?? undefined,
      startTime: new Date(e.start?.dateTime ?? e.start?.date ?? Date.now()),
      endTime: new Date(e.end?.dateTime ?? e.end?.date ?? Date.now()),
      timezone: e.start?.timeZone ?? 'UTC',
      attendees: (e.attendees ?? []).map((a) => ({
        email: a.email ?? '',
        name: a.displayName ?? undefined,
        responseStatus: a.responseStatus as 'accepted' | 'declined' | 'tentative' | 'needsAction' | undefined,
      })),
      meetingLink: e.hangoutLink ?? undefined,
      status: (e.status ?? 'confirmed') as 'confirmed' | 'cancelled' | 'tentative',
      createdAt: new Date(e.created ?? Date.now()),
      updatedAt: new Date(e.updated ?? Date.now()),
    };
  }
}
