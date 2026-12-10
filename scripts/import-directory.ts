/**
 * Loads companies to watch:
 *  1. config/seeds.json: the reader's hand-picked companies (gitignored; falls back to config/seeds.example.json)
 *  2. The LastRound AI ATS company directory (see src/directory.ts; CC BY 4.0, credit LastRound AI).
 * Safe to re-run: existing (ats, slug) pairs are left alone.
 */
import { sql } from '../src/db.ts';
import { DIRECTORY_URL, parseDirectory, type DirectoryRow } from '../src/directory.ts';

async function insert(rows: DirectoryRow[], source: string) {
  let added = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500).map(({ ats, slug, name }) => ({ ats, slug, name, source }));
    const result = await sql`insert into companies ${sql(chunk)} on conflict (ats, slug) do nothing`;
    added += result.count;
  }
  return added;
}

let seedsFile = Bun.file(new URL('../config/seeds.json', import.meta.url));
if (!(await seedsFile.exists())) {
  console.warn('config/seeds.json not found; using config/seeds.example.json');
  seedsFile = Bun.file(new URL('../config/seeds.example.json', import.meta.url));
}
const seeds = (await seedsFile.json()) as DirectoryRow[];
console.log(`seeds: ${await insert(seeds, 'seed')} added`);

if (!process.argv.includes('--seeds-only')) {
  const res = await fetch(DIRECTORY_URL);
  if (!res.ok) throw new Error(`directory download failed: ${res.status}`);
  const rows = parseDirectory(await res.text());
  console.log(`directory: ${rows.length} rows, ${await insert(rows, 'lastround')} added`);
}

await sql.close();
