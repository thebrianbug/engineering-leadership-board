/**
 * Parsers against real vendor responses saved in test/fixtures/ (no network). Refresh with
 * `bun run capture-fixtures`, then `bun test --update-snapshots`, and review the snapshot diff:
 * it shows exactly what changed in what each source sends and what the parser makes of it.
 */
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { isDemoBoard, parseCsvLine, parseDirectory } from '../src/directory.ts';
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

  // Real case (2026-12-11): the directory lists ATS vendors' demo and test boards, and one showed made-up roles on the board.
  test('demo and test boards are left out, real companies with similar names kept', () => {
    for (const slug of ['ashby-embed-demo-org', 'leverdemo', 'leverdemo-8', 'demo', 'example', 'agodasandbox', 'imcsandbox33', 'test', 'test1', 'testboard', 'testcompany', 'tester', 'testing', 'wekatest']) {
      expect(isDemoBoard(slug)).toBe(true);
    }
    for (const slug of ['sandboxaq', 'sandboxvr', 'testgorilla', 'testlio', 'democracyforward', 'finitestate']) {
      expect(isDemoBoard(slug)).toBe(false);
    }
    const rows = parseDirectory('ats_vendor,company_name,board_slug,last_crawled\nlever,Lever Demo,leverdemo,2026-08-01\nashby,Real Co,realco,2026-08-01');
    expect(rows.map((r) => r.slug)).toEqual(['realco']);
  });

  test('fails loudly if the columns change', () => {
    expect(() => parseDirectory('vendor,name,slug\nashby,X,x')).toThrow('unexpected directory columns');
  });
});

test('pacer lets a batch under the limit start at once, and makes the rest wait for the window', async () => {
  const pace = pacer(3, 200); // at most 3 starts in any 200 ms
  const starts: number[] = [];
  const t0 = Date.now();
  await mapLimit([1, 2, 3, 4, 5], 5, async () => {
    await pace();
    starts.push(Date.now() - t0);
  });
  starts.sort((a, b) => a - b);
  expect(starts.slice(0, 3).every((s) => s < 30)).toBe(true); // no waiting for the first 3
  expect(starts[3]).toBeGreaterThanOrEqual(195); // the 4th waits for the window
  expect(starts[4]).toBeLessThan(260); // and the 5th goes with it: no idle beyond the limit
});
