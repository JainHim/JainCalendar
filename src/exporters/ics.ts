import { EnrichedCalendarEvent } from '../types';

export function formatICalDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const year = date.getUTCFullYear();
  const month = pad(date.getUTCMonth() + 1);
  const day = pad(date.getUTCDate());
  const hours = pad(date.getUTCHours());
  const minutes = pad(date.getUTCMinutes());
  const seconds = pad(date.getUTCSeconds());
  return `${year}${month}${day}T${hours}${minutes}${seconds}Z`;
}

export function formatICalValue(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

/**
 * RFC 5545 Section 3.1 Content Line Folding:
 * Content lines SHOULD NOT be longer than 75 octets, excluding line breaks.
 * Folds by UTF-8 byte length without splitting multi-byte Unicode characters.
 */
export function foldICalLine(line: string): string {
  const maxOctets = 75;
  if (Buffer.byteLength(line, 'utf8') <= maxOctets) return line;

  const segments: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const char of line) {
    const charBytes = Buffer.byteLength(char, 'utf8');
    if (currentBytes + charBytes > maxOctets && current.length > 0) {
      segments.push(current);
      current = ` ${char}`;
      currentBytes = 1 + charBytes;
    } else {
      current += char;
      currentBytes += charBytes;
    }
  }

  if (current.length > 0) {
    segments.push(current);
  }
  return segments.join('\r\n');
}

export class ICalendarExporter {
  /** Generates RFC 5545 compliant iCalendar output for the given enriched events. */
  generateICS(events: EnrichedCalendarEvent[], calendarYear?: number): string {
    const resolvedYear =
      calendarYear ??
      (events.find(e => /^\d{4}-/.test(e.dateString))?.dateString.slice(0, 4) || '2026');

    const rawLines: string[] = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Jainism Community//Digambar Jain Calendar Sync CLI//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      `X-WR-CALNAME:Digambar Jain Calendar ${resolvedYear}`,
      'X-WR-TIMEZONE:UTC'
    ];

    for (const ev of events) {
      const dtStartStr = formatICalDate(ev.eventStartDate);
      const dtEndStr = formatICalDate(ev.eventEndDate);

      if (ev.isAllDay) {
        rawLines.push(
          'BEGIN:VEVENT',
          `UID:${ev.uid}`,
          `DTSTAMP:${dtStartStr}`,
          `DTSTART;VALUE=DATE:${dtStartStr.substring(0, 8)}`,
          `DTEND;VALUE=DATE:${dtEndStr.substring(0, 8)}`,
          `SUMMARY:${formatICalValue(ev.eventTitle)}`,
          `DESCRIPTION:${formatICalValue(ev.description)}`,
          `CATEGORIES:Digambar Jain,${ev.category}`,
          'END:VEVENT'
        );
      } else {
        // Timed Meal Prep or Temple Visit Reminder Event
        rawLines.push(
          'BEGIN:VEVENT',
          `UID:${ev.uid}`,
          `DTSTAMP:${dtStartStr}`,
          `DTSTART:${dtStartStr}`,
          `DTEND:${dtEndStr}`,
          `SUMMARY:${formatICalValue(ev.eventTitle)}`,
          `DESCRIPTION:${formatICalValue(ev.description)}`,
          'CATEGORIES:Digambar Jain,Reminder',
          'BEGIN:VALARM',
          'ACTION:DISPLAY',
          `DESCRIPTION:${formatICalValue(ev.eventTitle)}`,
          'TRIGGER:-PT0M',
          'END:VALARM',
          'END:VEVENT'
        );
      }
    }

    rawLines.push('END:VCALENDAR');

    const foldedLines = rawLines.map(line => foldICalLine(line));
    return foldedLines.join('\r\n');
  }
}
