import axios from 'axios';
import { BaseCalendarProvider } from './base';
import { RawJainEvent, Sect, EventCategory } from '../types';
import {
  findTirthankara,
  formatKalyanakTag,
  getCanonicalTirthankaraTitle
} from '../data/tirthankaras';

const MONTH_NAMES = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december'
];

interface VitragVaniDayItem {
  en_date: string;
  en_month: string;
  en_year: string;
  cal_tithi: string;
  cal_sud_vad: string; // 'Sud' | 'Vad'
  cal_month: string;
  cal_veer_year?: string;
  cal_atham_chaudas: string; // '1' if Ashtami or Chaturdashi
  cal_special_event?: string;
  cal_event_details?: string;
}

interface FestivalNormalizationRule {
  pattern: RegExp;
  resolve: (item: VitragVaniDayItem) => { title: string; tag: string };
}

const VITRAGVANI_FESTIVAL_RULES: FestivalNormalizationRule[] = [
  {
    pattern: /dashlakshan\s+dharma\s+parv\s+begins/i,
    resolve: item => ({
      title: /bhadarvo/i.test(item.cal_month)
        ? 'Das Lakshan Paryushan Prarambh (Uttam Kshama)'
        : 'Das Lakshan Vrat Prarambh',
      tag: /bhadarvo/i.test(item.cal_month) ? 'Festival' : 'Vrat'
    })
  },
  {
    pattern: /dashlakshan\s+dharma\s+parv\s+ends/i,
    resolve: item => ({
      title: /bhadarvo/i.test(item.cal_month)
        ? 'Anant Chaturdashi (Das Lakshan Samapt)'
        : 'Das Lakshan Vrat Purn',
      tag: /bhadarvo/i.test(item.cal_month) ? 'Festival' : 'Vrat'
    })
  },
  {
    pattern: /ashtanhika\s+festival\s+begins/i,
    resolve: () => ({ title: 'Ashtanika Vrat Prarambh', tag: 'Vrat' })
  },
  {
    pattern: /ashtanhika\s+festival\s+ends/i,
    resolve: () => ({ title: 'Ashtanika Vrat Purn', tag: 'Vrat' })
  },
  {
    pattern: /akshay\s+tritiya/i,
    resolve: () => ({ title: 'Akshay Tritiya (Rushabhdev Bhagwan Aahar din)', tag: 'Festival' })
  },
  {
    pattern: /shrut\s+panchmi/i,
    resolve: () => ({ title: 'Shrut Panchami (Jinvani Divas)', tag: 'Festival' })
  },
  {
    pattern: /vir\s+shashan\s+jayanti/i,
    resolve: () => ({ title: 'Veer Shasan Jayanti / Yug Parivartan Divas', tag: 'Festival' })
  },
  {
    pattern: /rakshabandhan/i,
    resolve: () => ({ title: 'Raksha Bandhan (Vishnukumar Muni)', tag: 'Festival' })
  },
  {
    pattern: /kshamavani\s+parva/i,
    resolve: () => ({ title: 'Kshama-vani Parva / Ratnatray Vrat Purn', tag: 'Festival' })
  },
  {
    pattern: /mahavir\s+janma\s+kaly/i,
    resolve: () => ({ title: 'Mahavir Jayanti (Janma Divas)', tag: 'Festival' })
  },
  {
    pattern: /mahavir\s+bhagwan\s+moksh\s+kaly/i,
    resolve: () => ({ title: 'Deepavali / Mahavir Nirvana / Gautam Swami Kevalgnan', tag: 'Festival' })
  },
  {
    pattern: /^new\s+year\s+begins/i,
    resolve: item => ({
      title: `Govardhan Puja / Nutan Varsh (Veer Nirvana Samvat ${item.cal_veer_year || '2554'})`,
      tag: 'Festival'
    })
  },
  {
    pattern: /aacharya\s+padvi\s+din/i,
    resolve: () => ({ title: 'Acharya Kundkund Padvi Din', tag: 'Festival' })
  }
];

function extractParvEvent(item: VitragVaniDayItem, day: number, month: number, year: number, source: string): RawJainEvent | null {
  const hasEight = /\b8\b/.test(item.cal_tithi);
  const hasFourteen = /\b14\b/.test(item.cal_tithi);
  if (item.cal_atham_chaudas !== '1' && !hasEight && !hasFourteen) {
    return null;
  }

  const paksha = item.cal_sud_vad === 'Sud' ? 'Shukla' : 'Krishna';
  const tithiName = hasEight ? 'Ashtami' : hasFourteen ? 'Chaturdashi' : `Tithi ${item.cal_tithi}`;
  return {
    title: `${paksha} ${tithiName}`,
    sect: 'Digambar',
    category: 'Parv',
    tag: tithiName,
    day,
    month,
    year,
    source
  };
}

function extractKalyanakEvents(item: VitragVaniDayItem, day: number, month: number, year: number, source: string): RawJainEvent[] {
  if (!item.cal_event_details) return [];

  const events: RawJainEvent[] = [];
  const seen = new Set<string>();
  const chunks = item.cal_event_details.split(/<br\s*\/?>/i).map(c => c.trim()).filter(Boolean);

  for (const chunk of chunks) {
    if (!/kaly[aā]+n/i.test(chunk)) continue;

    let canonicalTitle: string | undefined;
    const ordMatch = chunk.match(/(\d+)(?:st|nd|rd|th)\s+Tirthankar/i);
    if (ordMatch) {
      canonicalTitle = getCanonicalTirthankaraTitle(parseInt(ordMatch[1], 10));
    }
    if (!canonicalTitle) {
      const matched = findTirthankara(chunk);
      if (matched) canonicalTitle = getCanonicalTirthankaraTitle(matched.number);
    }
    if (!canonicalTitle) continue;

    const tag = formatKalyanakTag({
      garbh: /garbh/i.test(chunk),
      janma: /janm/i.test(chunk),
      tap: /\btap\b|diksha/i.test(chunk),
      gyan: /kevalgyan|\bgyan\b/i.test(chunk),
      moksha: /moksh|nirvan/i.test(chunk)
    });
    if (!tag) continue;

    const dedupeKey = `${canonicalTitle}|${tag}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    events.push({
      title: canonicalTitle,
      sect: 'Digambar',
      category: 'Kalyanak',
      tag,
      day,
      month,
      year,
      source
    });
  }

  return events;
}

function extractFestivalEvents(item: VitragVaniDayItem, day: number, month: number, year: number, source: string): RawJainEvent[] {
  const events: RawJainEvent[] = [];
  const seen = new Set<string>();

  const pushUnique = (title: string, category: EventCategory, tag: string) => {
    const key = `${title}|${category}`;
    if (seen.has(key)) return;
    seen.add(key);
    events.push({ title, sect: 'Digambar', category, tag, day, month, year, source });
  };

  if (item.cal_special_event && item.cal_special_event.trim() !== '') {
    const raw = item.cal_special_event.trim();
    const matchedRule = VITRAGVANI_FESTIVAL_RULES.find(r => r.pattern.test(raw));
    if (matchedRule) {
      const normalized = matchedRule.resolve(item);
      pushUnique(normalized.title, 'Festival', normalized.tag);
    } else {
      const category: EventCategory = raw.toLowerCase().includes('kalyanak') ? 'Kalyanak' : 'Festival';
      pushUnique(raw, category, category);
    }

    if (/ratnatrayvrat\s+begins/i.test(raw)) {
      pushUnique('Ratnatray Vrat Prarambh', 'Festival', 'Vrat');
    }
  }

  if (item.cal_event_details) {
    if (/sugandh\s+dashmi/i.test(item.cal_event_details)) {
      pushUnique('Sugandh Dashami Vrat', 'Festival', 'Vrat');
    }
    if (/ratnatrayvrat\s+begins/i.test(item.cal_event_details)) {
      pushUnique('Ratnatray Vrat Prarambh', 'Festival', 'Vrat');
    }
  }

  return events;
}

/**
 * Live Digambar calendar provider backed by VitragVani JSON feeds.
 */
export class VitragVaniProvider extends BaseCalendarProvider {
  name = 'vitragvani';
  sect: Sect = 'Digambar';

  async fetchMonth(year: number, month: number): Promise<RawJainEvent[]> {
    const monthName = MONTH_NAMES[month - 1];
    const url = `https://www.vitragvani.com/app-calendar/eng/calendar/${year}/${monthName}.json`;

    try {
      const response = await axios.get(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'
        },
        timeout: 10000
      });

      const items: VitragVaniDayItem[] = response.data?.calendar || [];
      const events: RawJainEvent[] = [];

      for (const item of items) {
        const day = parseInt(item.en_date, 10);
        if (isNaN(day)) continue;

        const parv = extractParvEvent(item, day, month, year, this.name);
        if (parv) events.push(parv);

        events.push(...extractKalyanakEvents(item, day, month, year, this.name));
        events.push(...extractFestivalEvents(item, day, month, year, this.name));
      }

      return events;
    } catch (err: any) {
      console.warn(`[VitragVani] Failed to fetch data for ${year}/${monthName}:`, err.message);
      return [];
    }
  }
}
