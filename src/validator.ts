import { RawJainEvent, ValidatedJainEvent } from './types';

const KALYANAK_PHASES = ['garbh', 'janma', 'tap', 'gyan', 'moksha'] as const;

function cleanEventTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/^shree\s+/, '')
    .replace(/\s+bhagwan$/, '')
    .replace(/[^a-z0-9]/g, '');
}

function extractKalyanakPhases(tag: string): string[] {
  const lower = tag.toLowerCase();
  return KALYANAK_PHASES.filter(phase => lower.includes(phase));
}

function isTagCompatible(primary: RawJainEvent, candidate: RawJainEvent): boolean {
  if (primary.category !== 'Kalyanak' && candidate.category !== 'Kalyanak') {
    return true;
  }
  const priPhases = extractKalyanakPhases(primary.tag);
  const candPhases = extractKalyanakPhases(candidate.tag);
  if (priPhases.length === 0 || candPhases.length === 0) {
    return true;
  }
  return priPhases.some(phase => candPhases.includes(phase));
}

export function normalizeKey(title: string, tag: string): string {
  const cleanTitle = cleanEventTitle(title);
  const cleanTag = tag.toLowerCase().replace(/[^a-z0-9]/g, '');
  return `${cleanTitle}_${cleanTag}`;
}

export function formatDateString(year: number, month: number, day: number): string {
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export class CrossValidationEngine {
  /** Cross-validates primary events against secondary events with Kalyanak phase disambiguation. */
  validateEvents(primaryEvents: RawJainEvent[], secondaryEvents: RawJainEvent[]): ValidatedJainEvent[] {
    const validatedList: ValidatedJainEvent[] = [];

    const secondaryMap = new Map<string, RawJainEvent[]>();
    for (const sec of secondaryEvents) {
      const key = `${cleanEventTitle(sec.title)}_m${sec.month}`;
      if (!secondaryMap.has(key)) {
        secondaryMap.set(key, []);
      }
      secondaryMap.get(key)!.push(sec);
    }

    for (const pri of primaryEvents) {
      const key = `${cleanEventTitle(pri.title)}_m${pri.month}`;
      const primaryDateStr = formatDateString(pri.year, pri.month, pri.day);
      const candidates = (secondaryMap.get(key) || []).filter(sec => isTagCompatible(pri, sec));

      const exactMatches = candidates.filter(
        sec => formatDateString(sec.year, sec.month, sec.day) === primaryDateStr
      );

      if (exactMatches.length > 0) {
        const uniqueSources = Array.from(new Set([pri.source, ...exactMatches.map(m => m.source)]));
        validatedList.push({
          title: pri.title,
          sect: pri.sect,
          category: pri.category,
          tag: pri.tag,
          dateString: primaryDateStr,
          validationStatus: 'VALIDATED_ZERO_ERROR',
          sources: uniqueSources
        });
      } else if (candidates.length > 0) {
        const mismatchedSec = candidates[0];
        const secDateStr = formatDateString(mismatchedSec.year, mismatchedSec.month, mismatchedSec.day);
        validatedList.push({
          title: pri.title,
          sect: pri.sect,
          category: pri.category,
          tag: pri.tag,
          dateString: primaryDateStr,
          validationStatus: 'DISCREPANCY',
          mismatchDetails: `Date discrepancy: ${pri.source} says ${primaryDateStr}, but ${mismatchedSec.source} says ${secDateStr}`,
          sources: [pri.source, mismatchedSec.source]
        });
      } else {
        validatedList.push({
          title: pri.title,
          sect: pri.sect,
          category: pri.category,
          tag: pri.tag,
          dateString: primaryDateStr,
          validationStatus: 'UNVALIDATED_SINGLE_SOURCE',
          sources: [pri.source]
        });
      }
    }

    return validatedList;
  }
}
