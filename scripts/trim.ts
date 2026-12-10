/** Shared by the fixture scripts: fixtures quote postings only briefly. */
const BOUNDARIES = ['&lt;/p&gt;', '&lt;/li&gt;', '&lt;/ul&gt;', '</p>', '</li>', '</ul>', '\n'];

/** Cuts long text at the last paragraph, list item, or line break before `max` characters. */
export function trimText(s: string, max: number): string {
  if (s.length <= max) return s;
  const head = s.slice(0, max);
  const end = Math.max(...BOUNDARIES.map((b) => { const i = head.lastIndexOf(b); return i < 0 ? -1 : i + b.length; }));
  return end > max / 3 ? head.slice(0, end) : head.slice(0, head.lastIndexOf(' '));
}
