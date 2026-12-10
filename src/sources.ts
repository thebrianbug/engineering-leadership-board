import { htmlToText } from './text.ts';
import type { Company, Posting } from './types.ts';

const UA = 'engineering-leadership-board/0.1 (open source job board reader)';

export async function getJson(url: string): Promise<unknown> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) });
    if (res.status === 404) throw new BoardGoneError(url);
    if (res.ok) return res.json();
    if (res.status === 429 || res.status >= 500) {
      await Bun.sleep(1000 * 2 ** attempt);
      continue;
    }
    throw new Error(`${res.status} ${url}`);
  }
  throw new Error(`gave up after retries: ${url}`);
}

export class BoardGoneError extends Error {}

// Response shapes: only the fields we use. Verified against live APIs 2026-12-09.
interface GreenhouseJobs {
  jobs: {
    id: number;
    title: string;
    absolute_url: string;
    location?: { name?: string };
    content?: string;
    first_published?: string;
    departments?: { name?: string }[];
  }[];
}
interface AshbyBoard {
  jobs: {
    id: string;
    title: string;
    jobUrl: string;
    location?: string;
    workplaceType?: string;
    isRemote?: boolean;
    isListed?: boolean;
    descriptionPlain?: string;
    publishedAt?: string;
    compensation?: { compensationTierSummary?: string };
    department?: string;
    team?: string;
  }[];
}
type LeverPostings = {
  id: string;
  text: string;
  hostedUrl: string;
  workplaceType?: string;
  categories?: { location?: string; allLocations?: string[]; department?: string; team?: string };
  descriptionPlain?: string;
  additionalPlain?: string;
  lists?: { text: string; content: string }[];
  createdAt?: number;
}[];

/** Each vendor's public job board endpoint. */
export function boardUrl(c: Pick<Company, 'ats' | 'slug'>): string {
  switch (c.ats) {
    case 'greenhouse':
      return `https://boards-api.greenhouse.io/v1/boards/${c.slug}/jobs?content=true`;
    case 'ashby':
      return `https://api.ashbyhq.com/posting-api/job-board/${c.slug}?includeCompensation=true`;
    case 'lever':
      return `https://api.lever.co/v0/postings/${c.slug}?mode=json`;
  }
}

export async function fetchBoard(c: Company): Promise<Posting[]> {
  return parseBoard(c, await getJson(boardUrl(c)));
}

/**
 * A vendor's raw response to normalized postings. Pure, so it can be tested offline against the
 * saved responses in test/fixtures/ (refresh them with `bun run capture-fixtures`).
 */
export function parseBoard(c: Company, raw: unknown): Posting[] {
  const base = { companyId: c.id, companyName: c.name };
  switch (c.ats) {
    case 'greenhouse': {
      const data = raw as GreenhouseJobs;
      return data.jobs.map((j) => ({
        ...base,
        id: `greenhouse:${c.slug}:${j.id}`,
        title: j.title.trim(),
        location: j.location?.name ?? '',
        workplace: null,
        url: j.absolute_url,
        comp: null,
        text: htmlToText(j.content ?? ''),
        postedAt: j.first_published ?? null,
        department: joinParts(...(j.departments ?? []).map((d) => d.name)),
      }));
    }
    case 'ashby': {
      const data = raw as AshbyBoard;
      return data.jobs
        .filter((j) => j.isListed !== false)
        .map((j) => ({
          ...base,
          id: `ashby:${c.slug}:${j.id}`,
          title: j.title.trim(),
          location: j.location ?? '',
          workplace: j.workplaceType ?? (j.isRemote ? 'Remote' : null),
          url: j.jobUrl,
          comp: j.compensation?.compensationTierSummary ?? null,
          text: (j.descriptionPlain ?? '').trim(),
          postedAt: j.publishedAt ?? null,
          department: joinParts(j.department, j.team),
        }));
    }
    case 'lever': {
      const data = raw as LeverPostings;
      return data.map((j) => ({
        ...base,
        id: `lever:${c.slug}:${j.id}`,
        title: j.text.trim(),
        location: j.categories?.allLocations?.join('; ') ?? j.categories?.location ?? '',
        workplace: j.workplaceType ?? null,
        url: j.hostedUrl,
        comp: null,
        text: [
          j.descriptionPlain ?? '',
          ...(j.lists ?? []).map((l) => `${l.text}\n${htmlToText(l.content)}`),
          j.additionalPlain ?? '',
        ]
          .join('\n\n')
          .trim(),
        postedAt: j.createdAt ? new Date(j.createdAt).toISOString() : null,
        department: joinParts(j.categories?.department, j.categories?.team),
      }));
    }
  }
}

/** "Product / Engineering" from a department and a team; repeats and blanks dropped, null if nothing is left. */
function joinParts(...parts: (string | undefined)[]): string | null {
  const kept = [...new Set(parts.map((p) => p?.trim()).filter((p): p is string => !!p))];
  return kept.length ? kept.join(' / ') : null;
}

/** Run `fn` over `items` with at most `limit` in flight. */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      try {
        results[i] = { status: 'fulfilled', value: await fn(items[i]) };
      } catch (reason) {
        results[i] = { status: 'rejected', reason };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/**
 * Spaces calls `60 / perMinute` seconds apart by when they start, not by sleeping after each: with two in flight,
 * a slow response overlaps the gap, so a run goes as fast as the rate limit allows and no faster.
 */
export function pacer(perMinute: number): () => Promise<void> {
  const gap = 60_000 / perMinute;
  let nextStart = 0;
  return async () => {
    const now = Date.now();
    const start = Math.max(now, nextStart);
    nextStart = start + gap;
    if (start > now) await Bun.sleep(start - now);
  };
}
