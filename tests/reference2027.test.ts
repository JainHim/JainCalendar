import { describe, it, expect } from 'vitest';
import { DigambarReferenceProvider } from '../src/providers/reference';
import { findTirthankara } from '../src/data/tirthankaras';
import { enrichJainEvent } from '../src/rules';
import { ICalendarExporter } from '../src/exporters/ics';
import { ValidatedJainEvent } from '../src/types';

describe('2027 Digambar Calendar Reference & Pipeline', () => {
  const provider = new DigambarReferenceProvider();
  const exporter = new ICalendarExporter();

  it('should cover all 12 months of 2027 with 49 Parv Tithis and 13 Rohini Vrats', async () => {
    const events = await provider.fetchYear(2027);
    expect(events.length).toBeGreaterThan(180);

    for (let m = 1; m <= 12; m++) {
      const monthEvents = events.filter(e => e.month === m);
      expect(monthEvents.length).toBeGreaterThanOrEqual(12);
      const monthParvs = monthEvents.filter(e => e.category === 'Parv');
      expect(monthParvs.length).toBeGreaterThanOrEqual(4);
      expect(monthParvs.length).toBeLessThanOrEqual(5);
    }
    expect(events.filter(e => e.category === 'Parv')).toHaveLength(49);

    const rohiniVrats = events.filter(e => e.title === 'Rohini Vrat');
    expect(rohiniVrats).toHaveLength(13);
    expect(rohiniVrats[12]).toMatchObject({ year: 2027, month: 12, day: 13 });
  });

  it('should resolve all 2027 Kalyanak titles against the 24 Tirthankaras database', async () => {
    const events = await provider.fetchYear(2027);
    const kalyanaks = events.filter(e => e.category === 'Kalyanak');
    expect(kalyanaks.length).toBeGreaterThan(80);

    for (const k of kalyanaks) {
      expect(findTirthankara(k.title)).toBeDefined();
    }
  });

  it('should generate unique UIDs and RFC 5545 octet-compliant ICS for all 2027 events', async () => {
    const rawEvents = await provider.fetchYear(2027);
    const validated: ValidatedJainEvent[] = rawEvents.map(ev => ({
      title: ev.title,
      sect: ev.sect,
      category: ev.category,
      tag: ev.tag,
      dateString: `${ev.year}-${String(ev.month).padStart(2, '0')}-${String(ev.day).padStart(2, '0')}`,
      validationStatus: 'VALIDATED_ZERO_ERROR',
      sources: [ev.source]
    }));

    const enriched = validated.flatMap(enrichJainEvent);
    const uids = new Set(enriched.map(e => e.uid));
    expect(uids.size).toBe(enriched.length);

    const ics = exporter.generateICS(enriched, 2027);
    expect(ics).toContain('X-WR-CALNAME:Digambar Jain Calendar 2027');
    for (const line of ics.split('\r\n')) {
      expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(75);
    }
  });
});
