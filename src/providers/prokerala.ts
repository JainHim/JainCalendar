import axios from 'axios';
import * as cheerio from 'cheerio';
import { BaseCalendarProvider } from './base';
import { RawJainEvent, Sect } from '../types';

const MONTH_INDEX: Record<string, number> = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
  july: 7, august: 8, september: 9, october: 10, november: 11, december: 12
};

/**
 * Live Rohini Vrat provider backed by Prokerala's annual IST Rohini Nakshatra schedule.
 */
export class ProkeralaRohiniProvider extends BaseCalendarProvider {
  name = 'prokerala_rohini';
  sect: Sect = 'Digambar';

  private yearCache = new Map<number, RawJainEvent[]>();

  async fetchYear(year: number): Promise<RawJainEvent[]> {
    if (this.yearCache.has(year)) {
      return this.yearCache.get(year)!;
    }

    const url = `https://www.prokerala.com/festivals/rohini-vrat.html?year=${year}`;
    try {
      const res = await axios.get(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
        },
        timeout: 10000
      });

      const $ = cheerio.load(res.data);
      const titleText = $('title').text();
      if (!titleText.includes(String(year))) {
        console.warn(`[${this.name}] Warning: Page title "${titleText}" did not confirm year ${year}.`);
        this.yearCache.set(year, []);
        return [];
      }

      const events: RawJainEvent[] = [];
      const seen = new Set<string>();

      $('table tr').each((_, tr) => {
        const text = $(tr).text().replace(/\s+/g, ' ').trim();
        const match = text.match(
          /^(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:st|nd|rd|th)?\b/i
        );
        if (!match) return;

        const month = MONTH_INDEX[match[1].toLowerCase()];
        const day = parseInt(match[2], 10);
        if (!month || isNaN(day)) return;

        const key = `${year}-${month}-${day}`;
        if (seen.has(key)) return;
        seen.add(key);

        events.push({
          title: 'Rohini Vrat',
          sect: 'Digambar',
          category: 'Festival',
          tag: 'Vrat',
          day,
          month,
          year,
          source: this.name
        });
      });

      this.yearCache.set(year, events);
      return events;
    } catch (err: any) {
      console.warn(`[${this.name}] Warning: Failed to fetch Rohini Vrat dates for ${year}:`, err.message);
      this.yearCache.set(year, []);
      return [];
    }
  }

  async fetchMonth(year: number, month: number): Promise<RawJainEvent[]> {
    const all = await this.fetchYear(year);
    return all.filter(e => e.month === month);
  }
}
