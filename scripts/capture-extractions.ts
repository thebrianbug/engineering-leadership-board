/**
 * Saves real model extractions of public postings into test/fixtures/extractions.json, so the whole path after the
 * model (quote checks, office placement, the screen) is tested offline against what a model really returns.
 * Costs one model call per posting (about 10): run it by hand when the prompt or schema changes, never in CI.
 *
 *   bun run capture-extractions, then bun test --update-snapshots, and read the snapshot diff.
 *
 * Uses only config/seeds.example.json, never a reader's own seeds. Up to 3 leadership roles per board, with text cut
 * to MAX_TEXT so fixtures quote postings only briefly; the model reads the same cut text, so the quotes still verify.
 */
import { extract, MODEL } from '../src/extract.ts';
import { fetchBoard } from '../src/sources.ts';
import { isLeadershipTitle } from '../src/titles.ts';
import type { Ats, Posting } from '../src/types.ts';
import { trimText } from './trim.ts';

const MAX_TEXT = 3000;
const PER_BOARD = 3;

const seeds = (await Bun.file(new URL('../config/seeds.example.json', import.meta.url)).json()) as { ats: Ats; slug: string; name: string }[];
const saved: { posting: Posting; model: string; extraction: unknown }[] = [];
for (const [i, s] of seeds.entries()) {
  const postings = (await fetchBoard({ id: i + 1, ...s })).filter((p) => isLeadershipTitle(p.title)).slice(0, PER_BOARD);
  for (const p of postings) {
    const posting: Posting = { ...p, text: trimText(p.text, MAX_TEXT) };
    try {
      saved.push({ posting, model: MODEL, extraction: await extract(posting) });
      console.log(`${s.name}: ${p.title}`);
    } catch (err) {
      console.warn(`${s.name}: ${p.title}: skipped (${String(err).slice(0, 120)})`);
    }
  }
}
if (saved.length === 0) throw new Error('no extractions saved; is a model key set in .env?');
await Bun.write(new URL('../test/fixtures/extractions.json', import.meta.url), JSON.stringify(saved, null, 2) + '\n');
console.log(`extractions.json: ${saved.length} postings`);
