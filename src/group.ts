/**
 * One board row per role: a company that posts the same title once per city (or country) gets one row listing every
 * location, not a row per posting. Each posting is still screened on its own location first, so the row can say
 * where the role fits a reader and where it doesn't. Pure; the board imports it.
 */
import type { Outcome } from './types.ts';

/** The fields grouping needs from a screened posting. */
export interface Groupable {
  company: string;
  title: string;
  verdict: Outcome;
  score: number;
  firstSeen: string; // YYYY-MM-DD
}

export interface RoleGroup<T extends Groupable> {
  key: string;
  /** The best-placed posting: its verdict, reasons, and link stand for the row. */
  lead: T;
  /** The same role's other postings, best first. */
  others: T[];
  /** The most recent first sighting among the postings, so a role posted in a new city counts as new. */
  firstSeen: string;
}

const ORDER: Record<Outcome, number> = { pass: 0, stretch: 1, fail: 2 };

/** Company and title, ignoring case and spacing: "Engineering Manager " and "engineering manager" are one role. */
export function roleKey(item: Pick<Groupable, 'company' | 'title'>): string {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${norm(item.company)}\u0000${norm(item.title)}`;
}

const better = <T extends Groupable>(a: T, b: T) =>
  ORDER[a.verdict] - ORDER[b.verdict] || b.score - a.score || b.firstSeen.localeCompare(a.firstSeen);

/** Groups screened postings into roles, best role first. Within a role, pass beats stretch beats fail. */
export function groupRoles<T extends Groupable>(items: T[]): RoleGroup<T>[] {
  const byKey = new Map<string, T[]>();
  for (const item of items) {
    const key = roleKey(item);
    const list = byKey.get(key);
    if (list) list.push(item);
    else byKey.set(key, [item]);
  }
  return [...byKey]
    .map(([key, members]) => {
      const [lead, ...others] = members.sort(better);
      const firstSeen = members.reduce((latest, m) => (m.firstSeen > latest ? m.firstSeen : latest), lead.firstSeen);
      return { key, lead, others, firstSeen };
    })
    .sort((a, b) => b.lead.score - a.lead.score || b.firstSeen.localeCompare(a.firstSeen));
}
