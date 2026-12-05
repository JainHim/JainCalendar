import axios from 'axios';
import * as cheerio from 'cheerio';
import { BaseCalendarProvider } from './base';
import { RawJainEvent, Sect } from '../types';
import {
  formatKalyanakTag,
  getCanonicalTirthankaraTitle
} from '../data/tirthankaras';

const BASE_URL = 'https://thejainreligion.in';

const DEVANAGARI_DIGITS: Record<string, string> = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9'
};

const HINDI_TIRTHANKAR_NUMBERS: Array<[string, number]> = [
  ['आदिनाथ', 1], ['ऋषभदेव', 1],
  ['अजितनाथ', 2],
  ['संभवनाथ', 3],
  ['अभिनंदननाथ', 4],
  ['सुमतिनाथ', 5],
  ['पद्मप्रभ', 6],
  ['सुपार्श्वनाथ', 7],
  ['चंद्रप्रभ', 8],
  ['पुष्पदंत', 9],
  ['शीतलनाथ', 10],
  ['श्रेयांसनाथ', 11],
  ['वासुपूज्य', 12],
  ['विमलनाथ', 13],
  ['अनंतनाथ', 14],
  ['धर्मनाथ', 15],
  ['शांतिनाथ', 16],
  ['कुंथुनाथ', 17],
  ['अरनाथ', 18],
  ['मल्लिनाथ', 19],
  ['मुनिसुव्रतनाथ', 20],
  ['नमिनाथ', 21],
  ['नेमिनाथ', 22],
  ['पार्श्वनाथ', 23],
  ['महावीर', 24]
];

function devanagariToAscii(text: string): string {
  return text.replace(/[०-९]/g, ch => DEVANAGARI_DIGITS[ch] || ch);
}

interface FestivalRule {
  test: (txt: string, slug: string) => boolean;
  resolve: (txt: string, slug: string) => { title: string; tag: string };
}

const TJR_FESTIVAL_RULES: FestivalRule[] = [
  { test: t => t.includes('रोहिणी व्रत'), resolve: () => ({ title: 'Rohini Vrat', tag: 'Vrat' }) },
  { test: t => t.includes('सोलहकारण') && t.includes('प्रारंभ'), resolve: () => ({ title: 'Shodashkaran Vrat Prarambh', tag: 'Vrat' }) },
  {
    test: (t, slug) => t.includes('सोलहकारण') && (t.includes('समाप्त') || t.includes('पूर्ण')) && !slug.includes('bhadrapad'),
    resolve: () => ({ title: 'Shodashkaran Vrat Purn', tag: 'Vrat' })
  },
  {
    test: (t, slug) => t.includes('दशलक्षण') && t.includes('प्रारंभ'),
    resolve: (_t, slug) => slug.includes('bhadrapad')
      ? { title: 'Das Lakshan Paryushan Prarambh (Uttam Kshama)', tag: 'Festival' }
      : { title: 'Das Lakshan Vrat Prarambh', tag: 'Vrat' }
  },
  {
    test: (t, slug) => t.includes('दशलक्षण') && t.includes('समाप्त'),
    resolve: (_t, slug) => slug.includes('bhadrapad')
      ? { title: 'Anant Chaturdashi (Das Lakshan Samapt)', tag: 'Festival' }
      : { title: 'Das Lakshan Vrat Purn', tag: 'Vrat' }
  },
  { test: t => t.includes('अष्टाह्निका') && t.includes('प्रारंभ'), resolve: () => ({ title: 'Ashtanika Vrat Prarambh', tag: 'Vrat' }) },
  { test: t => t.includes('अष्टाह्निका') && t.includes('समाप्त'), resolve: () => ({ title: 'Ashtanika Vrat Purn', tag: 'Vrat' }) },
  { test: t => t.includes('धूप-सुगंध दशमी'), resolve: () => ({ title: 'Sugandh Dashami Vrat', tag: 'Vrat' }) },
  { test: t => t.includes('रत्नत्रय व्रत प्रारंभ'), resolve: () => ({ title: 'Ratnatray Vrat Prarambh', tag: 'Vrat' }) },
  { test: t => t.includes('अनंत व्रत प्रारंभ'), resolve: () => ({ title: 'Anant Vrat Prarambh', tag: 'Vrat' }) },
  { test: t => t.includes('अक्षय तृतीया'), resolve: () => ({ title: 'Akshay Tritiya (Rushabhdev Bhagwan Aahar din)', tag: 'Festival' }) },
  { test: t => t.includes('श्रुत पंचमी'), resolve: () => ({ title: 'Shrut Panchami (Jinvani Divas)', tag: 'Festival' }) },
  { test: t => t.includes('वीर शासन जयंती'), resolve: () => ({ title: 'Veer Shasan Jayanti / Yug Parivartan Divas', tag: 'Festival' }) },
  { test: t => t.includes('रक्षाबंधन'), resolve: () => ({ title: 'Raksha Bandhan (Vishnukumar Muni)', tag: 'Festival' }) },
  { test: t => t.includes('गोकुल अष्टमी'), resolve: () => ({ title: 'Janmashtami', tag: 'Festival' }) },
  { test: t => t.includes('विजया दशमी'), resolve: () => ({ title: 'Vijayadashami (Dussehra)', tag: 'Festival' }) },
  { test: t => t.includes('धनतेरस'), resolve: () => ({ title: 'Dhanteras (Mahavir Nirvana Laghu Divas)', tag: 'Festival' }) },
  {
    test: t => t.includes('नूतन वर्षारंभ'),
    resolve: t => {
      const m = devanagariToAscii(t).match(/वीर निर्वाण संवत\s*(\d{4})/);
      const vs = m ? m[1] : '2554';
      return { title: `Govardhan Puja / Nutan Varsh (Veer Nirvana Samvat ${vs})`, tag: 'Festival' };
    }
  },
  { test: t => t.includes('भाईबीज'), resolve: () => ({ title: 'Bhai Dooj', tag: 'Festival' }) },
  { test: t => t.includes('लाभ पंचमी'), resolve: () => ({ title: 'Gyan Panchami', tag: 'Festival' }) },
  {
    test: (t, slug) => t.includes('कलश प्रतिपदा') && slug.includes('bhadrapad'),
    resolve: () => ({ title: 'Kshama-vani Parva / Ratnatray Vrat Purn', tag: 'Festival' })
  },
  {
    test: (t, slug) => t.includes('चातुर्मास') && t.includes('स्थापना') && slug.includes('ashadh'),
    resolve: () => ({ title: 'Chaturmaas Prarambh (Kalash Sthapna)', tag: 'Festival' })
  }
];

function parseKalyanakSpan(text: string): { title: string; tag: string } | null {
  const numEntry = HINDI_TIRTHANKAR_NUMBERS.find(([hi]) => text.includes(hi));
  if (!numEntry) return null;

  const title = getCanonicalTirthankaraTitle(numEntry[1]);
  if (!title) return null;

  const tag = formatKalyanakTag({
    garbh: text.includes('गर्भ'),
    janma: text.includes('जन्म'),
    tap: text.includes('दीक्षा') || text.includes('तप'),
    gyan: text.includes('ज्ञान'),
    moksha: text.includes('मोक्ष') || text.includes('निर्वाण')
  });
  if (!tag) return null;

  return { title, tag };
}

/**
 * Live Digambar Panchang scraper for thejainreligion.in.
 */
export class TheJainReligionProvider extends BaseCalendarProvider {
  name = 'thejainreligion';
  sect: Sect = 'Digambar';

  private yearCache = new Map<number, RawJainEvent[]>();

  private async fetchHtml(urlPath: string): Promise<string | null> {
    try {
      const res = await axios.get(`${BASE_URL}${urlPath}`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
        },
        timeout: 15000
      });
      return String(res.data);
    } catch {
      return null;
    }
  }

  private async discoverMonthSlugsForYear(year: number): Promise<string[]> {
    const slugs = new Set<string>();
    const entryHtml = await this.fetchHtml('/panchang/digambar/');
    if (!entryHtml) return [];

    const collectSlugs = (html: string) => {
      const $ = cheerio.load(html);
      $('a[href*="/panchang/digambar/"]').each((_, el) => {
        const href = $(el).attr('href') || '';
        const text = $(el).text();
        const fullYearMatch = href.match(/^\/panchang\/digambar\/(\d{4}-\d{4})$/);
        if (fullYearMatch) {
          slugs.add(fullYearMatch[1]);
          return;
        }
        const monthMatch = href.match(/^\/panchang\/digambar\/([a-z]+-\d{4})$/);
        if (monthMatch) {
          // Include all discovered month pages when year matches or isn't explicitly excluded
          if (!/\b20\d{2}\b/.test(text) || text.includes(String(year))) {
            slugs.add(monthMatch[1]);
          }
        }
      });
    };

    collectSlugs(entryHtml);

    // Follow discovered full-year overview pages (e.g., 2083-2084) to find all lunar months
    const overviewSlugs = [...slugs].filter(s => /^\d{4}-\d{4}$/.test(s));
    for (const ov of overviewSlugs) {
      slugs.delete(ov);
      const ovHtml = await this.fetchHtml(`/panchang/digambar/${ov}`);
      if (ovHtml) collectSlugs(ovHtml);
    }

    // Also probe the next Vikram Samvat kartik/margashirsha/paush pages if present
    const vsNext = year + 57;
    for (const prefix of ['kartik', 'margashirsha', 'paush']) {
      slugs.add(`${prefix}-${vsNext}`);
    }

    return [...slugs];
  }

  private parseMonthPage(slug: string, html: string, targetYear: number): RawJainEvent[] {
    const $ = cheerio.load(html);
    const events: RawJainEvent[] = [];
    const seen = new Set<string>();

    const pushUnique = (ev: RawJainEvent) => {
      const key = `${ev.year}-${ev.month}-${ev.day}|${ev.category}|${ev.title}|${ev.tag}`;
      if (seen.has(key)) return;
      seen.add(key);
      events.push(ev);
    };

    $('table').each((tableIndex, tableEl) => {
      const paksha = tableIndex === 0 ? 'Shukla' : 'Krishna';
      let currentRow: { year: number; month: number; day: number; tithi: string; isVriddhi: boolean } | null = null;
      let currentParvas: string[] = [];
      let currentKalyanaks: string[] = [];

      const flushDay = () => {
        if (!currentRow || currentRow.year !== targetYear) return;
        const { year, month, day, tithi, isVriddhi } = currentRow;

        const hasExplicitAshtami = currentParvas.some(p => p === 'अष्टमी');
        const hasExplicitChaudas = currentParvas.some(p => p === 'चौदस' || p === 'अनंत चतुर्दशी');
        const hasEightToken = /(^|\/)\s*8(\s|\/|$)/.test(tithi);
        const hasFourteenToken = /(^|\/)\s*14(\s|\/|$)/.test(tithi);

        if (hasExplicitAshtami || (!isVriddhi && hasEightToken)) {
          pushUnique({
            title: `${paksha} Ashtami`,
            sect: 'Digambar',
            category: 'Parv',
            tag: 'Ashtami',
            day,
            month,
            year,
            source: this.name
          });
        }
        if (hasExplicitChaudas || (!isVriddhi && hasFourteenToken)) {
          pushUnique({
            title: `${paksha} Chaturdashi`,
            sect: 'Digambar',
            category: 'Parv',
            tag: 'Chaturdashi',
            day,
            month,
            year,
            source: this.name
          });
        }

        for (const kText of currentKalyanaks) {
          if (kText.includes('महावीर निर्वाण कल्याणक')) {
            pushUnique({
              title: 'Shree Mahavir Bhagwan',
              sect: 'Digambar',
              category: 'Kalyanak',
              tag: 'Moksha Kalyanak',
              day,
              month,
              year,
              source: this.name
            });
            pushUnique({
              title: 'Deepavali / Mahavir Nirvana / Gautam Swami Kevalgnan',
              sect: 'Digambar',
              category: 'Festival',
              tag: 'Festival',
              day,
              month,
              year,
              source: this.name
            });
            continue;
          }

          if (kText.includes('महावीर जन्म कल्याणक')) {
            pushUnique({
              title: 'Mahavir Jayanti (Janma Divas)',
              sect: 'Digambar',
              category: 'Festival',
              tag: 'Festival',
              day,
              month,
              year,
              source: this.name
            });
          }

          const parsed = parseKalyanakSpan(kText);
          if (parsed) {
            pushUnique({
              title: parsed.title,
              sect: 'Digambar',
              category: 'Kalyanak',
              tag: parsed.tag,
              day,
              month,
              year,
              source: this.name
            });
          }
        }

        for (const pText of currentParvas) {
          const rule = TJR_FESTIVAL_RULES.find(r => r.test(pText, slug));
          if (rule) {
            const { title, tag } = rule.resolve(pText, slug);
            pushUnique({
              title,
              sect: 'Digambar',
              category: 'Festival',
              tag,
              day,
              month,
              year,
              source: this.name
            });
          }
        }
      };

      $(tableEl).find('tr').each((_, tr) => {
        const href = $(tr).find('a[href*="/panchang/digambar/"]').first().attr('href') || '';
        const dateMatch = href.match(/(\d{4})-(\d{2})-(\d{2})$/);
        if (dateMatch) {
          flushDay();
          const rawTithi = devanagariToAscii($(tr).find('td').eq(1).text().replace(/\s+/g, ' ').trim());
          currentRow = {
            year: parseInt(dateMatch[1], 10),
            month: parseInt(dateMatch[2], 10),
            day: parseInt(dateMatch[3], 10),
            tithi: rawTithi,
            isVriddhi: rawTithi.includes('वृद्धि')
          };
          currentParvas = [];
          currentKalyanaks = [];
        } else if ($(tr).hasClass('vsp-evr') && currentRow) {
          $(tr).find('span.vsp-c').each((__, sp) => {
            const cls = $(sp).attr('class') || '';
            const txt = $(sp).text().replace(/\s+/g, ' ').trim();
            if (!txt || cls.includes('vsp-c-yoga')) return;
            if (cls.includes('vsp-c-kalyanak')) {
              currentKalyanaks.push(txt);
            } else if (!cls.includes('vsp-c-punyatithi')) {
              currentParvas.push(txt);
            }
          });
        }
      });

      flushDay();
    });

    return events;
  }

  async fetchYear(year: number): Promise<RawJainEvent[]> {
    if (this.yearCache.has(year)) {
      return this.yearCache.get(year)!;
    }

    const slugs = await this.discoverMonthSlugsForYear(year);
    const allEvents: RawJainEvent[] = [];
    const seen = new Set<string>();

    for (const slug of slugs) {
      const html = await this.fetchHtml(`/panchang/digambar/${slug}`);
      if (!html) continue;
      const monthEvents = this.parseMonthPage(slug, html, year);
      for (const ev of monthEvents) {
        const key = `${ev.year}-${ev.month}-${ev.day}|${ev.category}|${ev.title}|${ev.tag}`;
        if (!seen.has(key)) {
          seen.add(key);
          allEvents.push(ev);
        }
      }
    }

    this.yearCache.set(year, allEvents);
    return allEvents;
  }

  async fetchMonth(year: number, month: number): Promise<RawJainEvent[]> {
    const yearEvents = await this.fetchYear(year);
    return yearEvents.filter(e => e.month === month);
  }
}
