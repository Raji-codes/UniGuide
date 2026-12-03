import {KnowledgeDocument} from '../types/rag';

export interface DeadlineItem {
  id: string;
  title: string;
  detail: string;
  dateIso: string; // YYYY-MM-DD
  displayDate: string;
  daysLeft: number;
  category: string;
  sourceTitle: string;
  isCustom?: boolean;
}

export interface CustomDeadlineInput {
  id: string;
  title: string;
  dateIso: string;
  category?: string;
}

const CUSTOM_DEADLINES_KEY = 'uniguide_custom_deadlines_v1';
const DISMISSED_DEADLINES_KEY = 'uniguide_dismissed_deadlines_v1';
const NOTIFIED_DEADLINES_KEY = 'uniguide_notified_deadlines_v1';

const MONTHS: Record<string, number> = {
  january: 0,
  jan: 0,
  february: 1,
  feb: 1,
  march: 2,
  mar: 2,
  april: 3,
  apr: 3,
  may: 4,
  june: 5,
  jun: 5,
  july: 6,
  jul: 6,
  august: 7,
  aug: 7,
  september: 8,
  sep: 8,
  sept: 8,
  october: 9,
  oct: 9,
  november: 10,
  nov: 10,
  december: 11,
  dec: 11,
};

const IGNORE_LINE_PATTERNS = [
  /\bissue\s*date\b/i,
  /\bpublished\s*(on|date)?\b/i,
  /\bupdated\s*(at|on)?\b/i,
  /\bacademic\s*year\b/i,
  /\bregulations?\s*\d{4}\b/i,
  /\badmit\s*cards?\s*(are\s*)?generated\b/i,
];

const DEADLINE_HINT_PATTERNS = [
  /\b(deadline|due|last\s*date|submit|submission|before|by|until|window|closes|cutoff|viva|evaluation|exam|hackathon|event\s*date|verification|renewal|return|registration|register|internship|report)\b/i,
];

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function toDateIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateIso(dateIso: string): Date | null {
  const match = dateIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const parsed = new Date(year, month, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

export function formatDisplayDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function diffDaysFromToday(target: Date, now = new Date()): number {
  const todayMs = startOfLocalDay(now).getTime();
  const targetMs = startOfLocalDay(target).getTime();
  return Math.round((targetMs - todayMs) / (1000 * 60 * 60 * 24));
}

function makeValidDate(year: number, monthIndex: number, day: number): Date | null {
  if (year < 2000 || year > 2100 || monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) {
    return null;
  }
  const d = new Date(year, monthIndex, day);
  if (d.getFullYear() !== year || d.getMonth() !== monthIndex || d.getDate() !== day) {
    return null;
  }
  return d;
}

function extractDatesFromLine(line: string, fallbackYear: number): Date[] {
  const results: Date[] = [];
  const seen = new Set<string>();

  const pushDate = (d: Date | null) => {
    if (!d) return;
    const iso = toDateIso(d);
    if (!seen.has(iso)) {
      seen.add(iso);
      results.push(d);
    }
  };

  // 1. "December 5, 2026" or "Dec 5" or "December 8 – December 9, 2026"
  const monthFirstRegex =
    /\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*(?:[-–—]|to)\s*(?:[a-z]+\s+)?\d{1,2}(?:st|nd|rd|th)?)?(?:,?\s*(\d{4}))?\b/gi;

  let m: RegExpExecArray | null;
  const lineYearMatch = line.match(/\b(20\d{2})\b/);
  const contextYear = lineYearMatch ? Number(lineYearMatch[1]) : fallbackYear;

  while ((m = monthFirstRegex.exec(line)) !== null) {
    const monthIndex = MONTHS[m[1].toLowerCase()];
    const day = Number(m[2]);
    const year = m[3] ? Number(m[3]) : contextYear;
    pushDate(makeValidDate(year, monthIndex, day));
  }

  // 2. "5 December 2026" or "5th Dec, 2026"
  const dayFirstRegex =
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)(?:,?\s*(\d{4}))?\b/gi;
  while ((m = dayFirstRegex.exec(line)) !== null) {
    const day = Number(m[1]);
    const monthIndex = MONTHS[m[2].toLowerCase()];
    const year = m[3] ? Number(m[3]) : contextYear;
    pushDate(makeValidDate(year, monthIndex, day));
  }

  // 3. ISO YYYY-MM-DD
  const isoRegex = /\b(20\d{2})-(\d{2})-(\d{2})\b/g;
  while ((m = isoRegex.exec(line)) !== null) {
    pushDate(makeValidDate(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  }

  // 4. DD/MM/YYYY or DD-MM-YYYY (common in Indian college notices)
  const dmyRegex = /\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/g;
  while ((m = dmyRegex.exec(line)) !== null) {
    const first = Number(m[1]);
    const second = Number(m[2]);
    const year = Number(m[3]);
    if (second <= 12) {
      pushDate(makeValidDate(year, second - 1, first));
    } else if (first <= 12) {
      pushDate(makeValidDate(year, first - 1, second));
    }
  }

  return results;
}

function cleanLineSummary(line: string, section: string): {title: string; detail: string} {
  const cleanedLine = line
    .replace(/^[-*•●▪◦\d.)\s]+/, '')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const cleanedSection = section
    .replace(/^Notice\s*\d+\s*:\s*/i, '')
    .replace(/\s*\(Circular[^)]*\)/gi, '')
    .trim();

  if (cleanedSection && cleanedSection !== 'Overview') {
    return {
      title: cleanedSection,
      detail: cleanedLine,
    };
  }

  const shortTitle =
    cleanedLine.length > 64 ? `${cleanedLine.slice(0, 61).trim()}...` : cleanedLine;
  return {
    title: shortTitle,
    detail: cleanedLine,
  };
}

export function loadCustomDeadlines(): CustomDeadlineInput[] {
  try {
    const raw = localStorage.getItem(CUSTOM_DEADLINES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function addCustomDeadline(
  title: string,
  dateIso: string,
  category = 'Notices',
): CustomDeadlineInput[] {
  const current = loadCustomDeadlines();
  const next: CustomDeadlineInput[] = [
    {
      id: `custom_dl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim(),
      dateIso,
      category,
    },
    ...current,
  ];
  localStorage.setItem(CUSTOM_DEADLINES_KEY, JSON.stringify(next));
  return next;
}

export function deleteCustomDeadline(id: string): CustomDeadlineInput[] {
  const next = loadCustomDeadlines().filter((d) => d.id !== id);
  localStorage.setItem(CUSTOM_DEADLINES_KEY, JSON.stringify(next));
  return next;
}

export function loadDismissedDeadlineIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DISMISSED_DEADLINES_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function dismissDeadlineId(id: string): Set<string> {
  const next = loadDismissedDeadlineIds();
  next.add(id);
  localStorage.setItem(DISMISSED_DEADLINES_KEY, JSON.stringify(Array.from(next)));
  return next;
}

export function extractUpcomingDeadlines(
  documents: KnowledgeDocument[],
  customDeadlines: CustomDeadlineInput[],
  now = new Date(),
): DeadlineItem[] {
  const items: DeadlineItem[] = [];
  const dedupeKeys = new Set<string>();
  const currentYear = now.getFullYear();

  // 1. User-created custom deadlines
  for (const custom of customDeadlines) {
    const parsed = parseDateIso(custom.dateIso);
    if (!parsed) continue;
    const daysLeft = diffDaysFromToday(parsed, now);
    if (daysLeft < 0) continue;

    const dedupeKey = `custom::${custom.dateIso}::${custom.title.toLowerCase()}`;
    if (dedupeKeys.has(dedupeKey)) continue;
    dedupeKeys.add(dedupeKey);

    items.push({
      id: custom.id,
      title: custom.title,
      detail: `Personal deadline set for ${formatDisplayDate(parsed)}.`,
      dateIso: custom.dateIso,
      displayDate: formatDisplayDate(parsed),
      daysLeft,
      category: custom.category || 'Notices',
      sourceTitle: 'Personal Reminder',
      isCustom: true,
    });
  }

  // 2. Deadlines extracted from indexed documents (Notices, uploaded PDFs, etc.)
  for (const doc of documents) {
    for (const chunk of doc.chunks) {
      const lines = chunk.content.split(/\r?\n/);
      let activeSection = chunk.section || doc.title;

      for (const rawLine of lines) {
        const heading = rawLine.trim().match(/^#{1,3}\s+(.+)$/);
        if (heading) {
          activeSection = heading[1].trim();
          continue;
        }

        if (!rawLine.trim()) continue;
        if (IGNORE_LINE_PATTERNS.some((p) => p.test(rawLine))) continue;

        const hasHint =
          DEADLINE_HINT_PATTERNS.some((p) => p.test(rawLine)) ||
          DEADLINE_HINT_PATTERNS.some((p) => p.test(activeSection)) ||
          doc.category === 'Notices';

        if (!hasHint) continue;

        const dates = extractDatesFromLine(rawLine, currentYear);
        if (dates.length === 0) continue;

        const targetDate = dates[0];
        const daysLeft = diffDaysFromToday(targetDate, now);
        if (daysLeft < 0) continue;

        const dateIso = toDateIso(targetDate);
        const {title, detail} = cleanLineSummary(rawLine, activeSection);
        const dedupeKey = `${doc.doc_id}::${dateIso}::${title.toLowerCase()}`;
        if (dedupeKeys.has(dedupeKey)) continue;
        dedupeKeys.add(dedupeKey);

        const titleSlug = title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .slice(0, 32);

        items.push({
          id: `doc_dl_${doc.doc_id}_${dateIso}_${titleSlug}`,
          title,
          detail,
          dateIso,
          displayDate: formatDisplayDate(targetDate),
          daysLeft,
          category: String(doc.category || 'Notices'),
          sourceTitle: doc.title,
          isCustom: false,
        });
      }
    }
  }

  items.sort((a, b) => a.daysLeft - b.daysLeft || a.dateIso.localeCompare(b.dateIso));
  return items;
}

export function getUrgencyLabel(daysLeft: number): string {
  if (daysLeft === 0) return 'Due today';
  if (daysLeft === 1) return 'Tomorrow';
  if (daysLeft === 2) return 'In 2 days';
  return `In ${daysLeft} days`;
}

export function notifyUrgentDeadlinesInBrowser(urgentItems: DeadlineItem[]): void {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted' || urgentItems.length === 0) return;

  const todayKey = toDateIso(new Date());
  let notified: Record<string, string> = {};
  try {
    const raw = localStorage.getItem(NOTIFIED_DEADLINES_KEY);
    if (raw) notified = JSON.parse(raw) || {};
  } catch {
    notified = {};
  }

  let updated = false;
  for (const item of urgentItems) {
    const stampKey = `${item.title}::${item.dateIso}`;
    if (notified[stampKey] === todayKey) continue;

    try {
      new Notification(`UniGuide Reminder · ${getUrgencyLabel(item.daysLeft)}`, {
        body: `${item.title} (${item.displayDate})`,
      });
      notified[stampKey] = todayKey;
      updated = true;
    } catch {
      // Ignore notification errors in restricted contexts
    }
  }

  if (updated) {
    localStorage.setItem(NOTIFIED_DEADLINES_KEY, JSON.stringify(notified));
  }
}
