import { z } from 'zod';

/** A reader's own mark on a role: starred to come back to, or hidden to clear it out of the verdict tabs. */
export type Mark = 'star' | 'hide';

// Kept apart from the filters, so resetting the filters keeps the marks. Keyed by role (company and title, see
// roleKey in src/group.ts), so a mark covers every location of a role, including ones posted later.
const KEY = 'elb:marks';
const MarksSchema = z.record(z.string(), z.enum(['star', 'hide']));

/** The marks saved in this browser; none if nothing is saved or what's saved doesn't parse. */
export function loadMarks(): Record<string, Mark> {
  try {
    const parsed = MarksSchema.safeParse(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

export function saveMarks(marks: Record<string, Mark>): void {
  localStorage.setItem(KEY, JSON.stringify(marks));
}
