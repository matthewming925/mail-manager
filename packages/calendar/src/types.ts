import { z } from 'zod';
import type { CalendarProvider } from '@prisma/client';

// ============================================================================
// Calendar Provider Interface
// ============================================================================

export interface CalendarProviderClient {
  readonly provider: CalendarProvider;
  authenticate(): Promise<void>;
  refreshAccessToken(): Promise<string>;
  createEvent(accountId: string, event: CalendarEventInput): Promise<CalendarEvent>;
  updateEvent(accountId: string, eventId: string, event: CalendarEventInput): Promise<CalendarEvent>;
  deleteEvent(accountId: string, eventId: string): Promise<void>;
  getEvent(accountId: string, eventId: string): Promise<CalendarEvent>;
  getAvailability(
    accountId: string,
    timeRange: TimeRange,
    attendeeEmails?: string[],
  ): Promise<AvailabilitySlot[]>;
}

export interface TimeRange {
  start: Date;
  end: Date;
}

export interface AvailabilitySlot {
  start: Date;
  end: Date;
  available: boolean;
}

export interface CalendarEventInput {
  title: string;
  description?: string;
  location?: string;
  startTime: Date;
  endTime: Date;
  timezone: string;
  attendees?: Attendee[];
  meetingLink?: string;
  reminderMinutes?: number;
}

export interface Attendee {
  email: string;
  name?: string;
  responseStatus?: 'accepted' | 'declined' | 'tentative' | 'needsAction';
}

export interface CalendarEvent {
  id: string;
  providerEventId: string;
  title: string;
  description?: string;
  location?: string;
  startTime: Date;
  endTime: Date;
  timezone: string;
  attendees: Attendee[];
  meetingLink?: string;
  status: 'confirmed' | 'cancelled' | 'tentative';
  createdAt: Date;
  updatedAt: Date;
}

// ============================================================================
// Zod Schemas
// ============================================================================

export const AttendeeSchema = z.object({
  email: z.string().email(),
  name: z.string().optional(),
  responseStatus: z.enum(['accepted', 'declined', 'tentative', 'needsAction']).optional(),
});

export const CalendarEventInputSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  location: z.string().optional(),
  startTime: z.date(),
  endTime: z.date(),
  timezone: z.string(),
  attendees: z.array(AttendeeSchema).default([]),
  meetingLink: z.string().url().optional(),
  reminderMinutes: z.number().int().positive().optional(),
});

export const AvailabilitySlotSchema = z.object({
  start: z.date(),
  end: z.date(),
  available: z.boolean(),
});

// ============================================================================
// Factory functions
// ============================================================================

export async function createCalendarClient(
  provider: CalendarProvider,
  credentials: {
    clientId: string;
    clientSecret: string;
    redirectUri: string;
    tenantId?: string;
    getStoredTokens: () => Promise<{ accessToken: string; refreshToken: string; expiresAt: number }>;
    onTokenUpdate: (tokens: { access_token: string; refresh_token?: string; expires_in: number }) => Promise<void>;
  },
): Promise<CalendarProviderClient> {
  if (provider === 'GOOGLE') {
    const { GoogleCalendarClient } = await import('./google.js');
    return new GoogleCalendarClient(
      credentials.clientId,
      credentials.clientSecret,
      credentials.redirectUri,
      credentials.getStoredTokens,
      credentials.onTokenUpdate,
    );
  } else {
    const { MicrosoftCalendarClient } = await import('./microsoft.js');
    return new MicrosoftCalendarClient(
      credentials.clientId,
      credentials.clientSecret,
      credentials.tenantId ?? '',
      credentials.redirectUri,
      credentials.getStoredTokens,
      credentials.onTokenUpdate,
    );
  }
}
