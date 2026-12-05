import { google, calendar_v3 } from 'googleapis';
import { EnrichedCalendarEvent } from '../types';

export function getDedicatedCalendarName(year: number = 2026): string {
  return `Digambar Jain Calendar ${year}`;
}

export const DEDICATED_CALENDAR_NAME = getDedicatedCalendarName(2026);

export class GoogleCalendarSyncEngine {
  private calendar: calendar_v3.Calendar;

  constructor(authClient: any) {
    this.calendar = google.calendar({ version: 'v3', auth: authClient });
  }

  async getOrCreateDedicatedCalendar(year: number = 2026): Promise<string> {
    const calendarName = getDedicatedCalendarName(year);
    const listRes = await this.calendar.calendarList.list();
    const calendars = listRes.data.items || [];

    const existing = calendars.find(c => c.summary === calendarName);
    if (existing && existing.id) {
      console.log(`[GCal Sync] Using existing dedicated calendar: "${calendarName}" (ID: ${existing.id})`);
      return existing.id;
    }

    console.log(`[GCal Sync] Creating new dedicated Google Calendar: "${calendarName}"...`);
    const createRes = await this.calendar.calendars.insert({
      requestBody: {
        summary: calendarName,
        description: 'Digambar Jain Calendar Events, Kalyanaks, Parv Tithis, and Fasting Reminders',
        timeZone: 'UTC'
      }
    });

    const newCalendarId = createRes.data.id!;
    console.log(`[GCal Sync] Successfully created dedicated calendar (ID: ${newCalendarId})`);
    return newCalendarId;
  }

  async syncEvent(calendarId: string, event: EnrichedCalendarEvent): Promise<{ status: 'inserted' | 'updated' | 'skipped'; gcalId?: string }> {
    if (event.validationStatus === 'DISCREPANCY') {
      console.warn(`[GCal Sync] Skipping event with DISCREPANCY: ${event.title} (${event.dateString})`);
      return { status: 'skipped' };
    }

    const gcalEvent: calendar_v3.Schema$Event = {
      summary: event.eventTitle,
      description: event.description,
      extendedProperties: {
        private: {
          jainUid: event.uid,
          jainSect: event.sect,
          validationStatus: event.validationStatus
        }
      }
    };

    if (event.isAllDay) {
      gcalEvent.start = { date: event.dateString };
      gcalEvent.end = { date: event.dateString };
    } else {
      gcalEvent.start = { dateTime: event.eventStartDate.toISOString() };
      gcalEvent.end = { dateTime: event.eventEndDate.toISOString() };
      gcalEvent.reminders = {
        useDefault: false,
        overrides: [
          { method: 'popup', minutes: 0 },
          { method: 'popup', minutes: 15 }
        ]
      };
    }

    const existingRes = await this.calendar.events.list({
      calendarId,
      privateExtendedProperty: [`jainUid=${event.uid}`]
    });

    const existingEvents = existingRes.data.items || [];

    if (existingEvents.length > 0) {
      const existingId = existingEvents[0].id!;
      await this.calendar.events.update({
        calendarId,
        eventId: existingId,
        requestBody: gcalEvent
      });
      return { status: 'updated', gcalId: existingId };
    } else {
      const insertRes = await this.calendar.events.insert({
        calendarId,
        requestBody: gcalEvent
      });
      return { status: 'inserted', gcalId: insertRes.data.id || undefined };
    }
  }

  async syncAllEvents(events: EnrichedCalendarEvent[], year?: number): Promise<{ inserted: number; updated: number; skipped: number }> {
    const inferredYear = year ?? Number(events.find(e => /^\d{4}-/.test(e.dateString))?.dateString.slice(0, 4) || 2026);
    const calendarId = await this.getOrCreateDedicatedCalendar(inferredYear);
    let inserted = 0;
    let updated = 0;
    let skipped = 0;

    for (const ev of events) {
      const result = await this.syncEvent(calendarId, ev);
      if (result.status === 'inserted') inserted++;
      else if (result.status === 'updated') updated++;
      else if (result.status === 'skipped') skipped++;
    }

    return { inserted, updated, skipped };
  }

  async cleanEvents(calendarId: string = 'primary', query: string = 'Digambar Jain'): Promise<number> {
    console.log(`[GCal Clean] Searching for events matching "${query}" on calendar "${calendarId}"...`);

    let deletedCount = 0;
    let pageToken: string | undefined = undefined;

    do {
      const res: calendar_v3.Schema$Events = (await this.calendar.events.list({
        calendarId,
        q: query,
        maxResults: 250,
        pageToken
      })).data;

      const items = res.items || [];
      if (items.length === 0) break;

      console.log(`[GCal Clean] Found ${items.length} events on current page. Deleting...`);

      for (const item of items) {
        if (item.id) {
          try {
            await this.calendar.events.delete({
              calendarId,
              eventId: item.id
            });
            deletedCount++;
            process.stdout.write(`\r   🧹 Deleted ${deletedCount} events...`);
          } catch (err: any) {
            console.warn(`\n   ⚠️ Failed to delete event ${item.id}:`, err.message);
          }
        }
      }

      pageToken = res.nextPageToken || undefined;
    } while (pageToken);

    console.log(`\n\n✨ Total ${deletedCount} events successfully deleted from Google Calendar.`);
    return deletedCount;
  }
}
