/**
 * Repo hygiene, checked on every `bun test` instead of left to memory:
 *  - no em dashes or " - " asides in anything a person reads;
 *  - no private terms in any file that is or would be committed (tracked, or untracked and not ignored). The terms come from gitignored files (config/private-terms.txt, one
 *    per line, plus the company names in config/seeds.json), so the check runs only where those exist.
 */
import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const tracked = Bun.spawnSync(['git', 'ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root }).stdout.toString().trim().split('\n');
const read = (f: string) => readFileSync(root + f, 'utf8');

describe('prose style', () => {
  const prose = tracked.filter((f) => f.endsWith('.md') || (f.startsWith('web/src/') && f.endsWith('.svelte')));
  // In a Svelte file only the markup is prose; <script> and <style> are blanked (keeping line numbers).
  const proseOf = (f: string) =>
    f.endsWith('.svelte')
      ? read(f).replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, (block) => block.replace(/[^\n]/g, ''))
      : read(f);
  test.each(prose)('%s has no em dashes or " - " asides', (f) => {
    const offending = proseOf(f)
      .split('\n')
      .map((line, i) => ({ line, n: i + 1 }))
      .filter(({ line }) => line.includes('—') || /\S - \S/.test(line))
      .map(({ line, n }) => `${f}:${n}: ${line.trim()}`);
    expect(offending).toEqual([]);
  });
});

const termsFile = root + 'config/private-terms.txt';
const seedsFile = root + 'config/seeds.json';
const privateTerms = [
  ...(existsSync(termsFile) ? read('config/private-terms.txt').split('\n') : []),
  ...(existsSync(seedsFile) ? (JSON.parse(read('config/seeds.json')) as { name: string }[]).map((s) => s.name) : []),
]
  .map((t) => t.trim())
  .filter((t) => t && !t.startsWith('#'));

describe.skipIf(privateTerms.length === 0)('privacy', () => {
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(^|[^a-z0-9])(${privateTerms.map(escape).join('|')})($|[^a-z0-9])`, 'i');
  const files = tracked.filter((f) => f !== 'bun.lock' && existsSync(root + f));
  test('no tracked file contains a private term', () => {
    const hits = files.flatMap((f) =>
      read(f)
        .split('\n')
        .flatMap((line, i) => (pattern.test(line) ? [`${f}:${i + 1}: ${line.trim().slice(0, 120)}`] : [])),
    );
    expect(hits).toEqual([]);
  });
});
