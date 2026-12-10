/**
 * Parsers against real vendor responses saved in test/fixtures/ (no network). Refresh with
 * `bun run capture-fixtures`, then `bun test --update-snapshots`, and review the snapshot diff:
 * it shows exactly what changed in what each source sends and what the parser makes of it.
 */
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { parseCsvLine, parseDirectory } from '../src/directory.ts';
import { mapLimit, pacer, parseBoard } from '../src/sources.ts';
import { isLeadershipTitle } from '../src/titles.ts';
import type { Ats, Company } from '../src/types.ts';

const dir = new URL('fixtures/', import.meta.url);
const boards = readdirSync(dir)
  .filter((f) => /^(greenhouse|ashby|lever)-.*\.json$/.test(f))
  .map((file) => {
    const [ats, slug] = file.replace('.json', '').split(/-(.*)/) as [Ats, string];
    const company: Company = { id: 1, ats, slug, name: slug };
    return { file, company, raw: JSON.parse(readFileSync(new URL(file, dir), 'utf8')) };
  });

describe.each(boards)('$file', ({ company, raw }) => {
  const postings = parseBoard(company, raw);

  test('parses to normalized postings', () => {
    expect(postings.length).toBeGreaterThan(0);
    for (const p of postings) {
      expect(p.id.startsWith(`${company.ats}:${company.slug}:`)).toBe(true);
      expect(p.title).toBe(p.title.trim());
      expect(p.title.length).toBeGreaterThan(0);
      expect(p.url).toMatch(/^https:\/\//);
      expect(p.text.length).toBeGreaterThan(0);
      // Plain text only: no tags or entities left for the model to quote back and fail verification on.
      expect(p.text).not.toMatch(/<\/?[a-z][^>]*>|&(#\d+|#x[0-9a-f]+|[a-z]+);/i);
      if (p.postedAt) expect(Number.isNaN(Date.parse(p.postedAt))).toBe(false);
    }
  });

  if (company.ats === 'ashby') {
    test('skips unlisted jobs', () => {
      const unlisted = (raw.jobs as { id: string; isListed?: boolean }[]).filter((j) => j.isListed === false);
      for (const j of unlisted) expect(postings.some((p) => p.id.endsWith(`:${j.id}`))).toBe(false);
    });
  }

  test('matches the snapshot', () => {
    expect(postings.map((p) => ({ ...p, leadership: isLeadershipTitle(p.title) }))).toMatchSnapshot();
  });
});

describe('LastRound directory', () => {
  const csv = readFileSync(new URL('lastround-directory.csv', dir), 'utf8');

  test('parses rows, including quoted names with commas', () => {
    const rows = parseDirectory(csv);
    expect(rows.length).toBe(csv.trim().split('\n').length - 1);
    expect(rows.find((r) => r.slug === '80000hours')?.name).toBe('80,000 Hours');
    expect(rows).toMatchSnapshot();
  });

  test('doubled quotes inside a quoted field', () => {
    expect(parseCsvLine('ashby,"The ""Best"" Co",best,2026-07-12')).toEqual(['ashby', 'The "Best" Co', 'best', '2026-07-12']);
  });

  test('fails loudly if the columns change', () => {
    expect(() => parseDirectory('vendor,name,slug\nashby,X,x')).toThrow('unexpected directory columns');
  });
});

test('pacer spaces call starts evenly, and overlapping work does not add waiting', async () => {
  const pace = pacer(600); // one start every 100 ms
  const starts: number[] = [];
  const t0 = Date.now();
  // Two workers, each "request" taking 150 ms: starts stay ~100 ms apart, as the limit allows.
  await mapLimit([1, 2, 3, 4], 2, async () => {
    await pace();
    starts.push(Date.now() - t0);
    await Bun.sleep(150);
  });
  const gaps = starts.slice(1).map((s, i) => s - starts[i]);
  for (const g of gaps) expect(g).toBeGreaterThanOrEqual(95);
  expect(starts[3]).toBeLessThan(400); // 4 starts at 0, 100, 200, 300 ms: no extra idle
});
