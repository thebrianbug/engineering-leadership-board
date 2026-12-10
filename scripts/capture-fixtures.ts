/**
 * Saves real responses from each external source into test/fixtures/, so parsers can be tested and
 * debugged offline: `bun run capture-fixtures`, then `bun test --update-snapshots` and review the diff.
 *
 * Uses only config/seeds.example.json, never a reader's own seeds. Keeps a handful of jobs per board,
 * chosen to cover the parser's edge cases, and trims long text so fixtures stay small and quote
 * postings only briefly. Every other field is kept exactly as the vendor sent it.
 */
import { DIRECTORY_URL } from '../src/directory.ts';
import { boardUrl, getJson } from '../src/sources.ts';
import { isLeadershipTitle } from '../src/titles.ts';
import type { Ats } from '../src/types.ts';

const OUT = new URL('../test/fixtures/', import.meta.url);
const MAX_TEXT = 1500;
const BOUNDARIES = ['&lt;/p&gt;', '&lt;/li&gt;', '&lt;/ul&gt;', '</p>', '</li>', '</ul>', '\n'];

/** Cuts long text at the last paragraph, list item, or line break before MAX_TEXT. */
function trimText(s: string): string {
  if (s.length <= MAX_TEXT) return s;
  const head = s.slice(0, MAX_TEXT);
  const end = Math.max(...BOUNDARIES.map((b) => { const i = head.lastIndexOf(b); return i < 0 ? -1 : i + b.length; }));
  return end > MAX_TEXT / 3 ? head.slice(0, end) : head.slice(0, head.lastIndexOf(' '));
}

function trimDeep(v: unknown): unknown {
  if (typeof v === 'string') return trimText(v);
  if (Array.isArray(v)) return v.map(trimDeep);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trimDeep(x)]));
  return v;
}

type Job = Record<string, any>;
const titleOf = (j: Job) => String(j.title ?? j.text ?? '');

/** Up to 3 leadership titles, 2 others, and one job for each vendor-specific case the parser handles. */
function pick(ats: Ats, jobs: Job[]): Job[] {
  const chosen = new Set<Job>([
    ...jobs.filter((j) => isLeadershipTitle(titleOf(j))).slice(0, 3),
    ...jobs.filter((j) => !isLeadershipTitle(titleOf(j))).slice(0, 2),
  ]);
  const add = (j: Job | undefined) => j && chosen.add(j);
  if (ats === 'ashby') {
    add(jobs.find((j) => j.compensation?.compensationTierSummary));
    add(jobs.find((j) => j.isListed === false));
    add(jobs.find((j) => !j.workplaceType && j.isRemote));
  }
  if (ats === 'lever') {
    add(jobs.find((j) => j.lists?.length && j.additionalPlain));
    add(jobs.find((j) => (j.categories?.allLocations?.length ?? 0) > 1));
  }
  if (ats === 'greenhouse') add(jobs.find((j) => /&amp;[a-z]+;/.test(j.content ?? '')));
  return [...chosen];
}

const seeds = (await Bun.file(new URL('../config/seeds.example.json', import.meta.url)).json()) as { ats: Ats; slug: string }[];
for (const s of seeds) {
  const raw = (await getJson(boardUrl(s))) as Job | Job[];
  const jobs = Array.isArray(raw) ? raw : (raw.jobs as Job[]);
  if (jobs.length === 0) throw new Error(`${s.ats}/${s.slug} has no jobs; pick another example seed`);
  const kept = pick(s.ats, jobs).map(trimDeep);
  const fixture = Array.isArray(raw) ? kept : { ...raw, jobs: kept };
  const file = `${s.ats}-${s.slug}.json`;
  await Bun.write(new URL(file, OUT), JSON.stringify(fixture, null, 2) + '\n');
  console.log(`${file}: ${kept.length} of ${jobs.length} jobs`);
}

// The directory: the header, the first rows, and rows with quoted names (commas, doubled quotes).
const res = await fetch(DIRECTORY_URL);
if (!res.ok) throw new Error(`directory download failed: ${res.status}`);
const lines = (await res.text()).trim().split(/\r?\n/);
const quoted = lines.filter((l) => /"[^"]*,[^"]*"/.test(l)).slice(0, 3);
const doubled = lines.filter((l) => l.includes('""')).slice(0, 2);
const csv = [...new Set([...lines.slice(0, 16), ...quoted, ...doubled])].join('\n') + '\n';
await Bun.write(new URL('lastround-directory.csv', OUT), csv);
console.log(`lastround-directory.csv: ${csv.trim().split('\n').length - 1} of ${lines.length - 1} rows`);
