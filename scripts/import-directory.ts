/**
 * Loads companies to watch:
 *  1. config/seeds.json: the reader's hand-picked companies (gitignored; falls back to config/seeds.example.json)
 *  2. The LastRound AI ATS company directory (CC BY 4.0, Aug 2026 snapshot, ~9.9k boards).
 *     Attribution required for public use: LastRound AI, https://datahub.io/lastroundai-hiring-data/lastroundai-hiring-data
 * Safe to re-run: existing (ats, slug) pairs are left alone.
 */
import { sql } from '../src/db.ts';
import type { Ats } from '../src/types.ts';

const DIRECTORY_URL =
  'https://datahub.io/lastroundai-hiring-data/lastroundai-hiring-data/_r/-/ats-directory/lastroundai-ats-company-directory-2026-08.csv';

interface Row {
  ats: Ats;
  slug: string;
  name: string;
  source: string;
}

/** Minimal CSV line parser: handles quoted fields with commas and doubled quotes. */
export function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      out.push(field);
      field = '';
    } else field += ch;
  }
  out.push(field);
  return out;
}

async function insert(rows: Row[]) {
  let added = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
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
const seeds = (await seedsFile.json()) as { ats: Ats; slug: string; name: string }[];
console.log(`seeds: ${await insert(seeds.map(({ ats, slug, name }) => ({ ats, slug, name, source: 'seed' })))} added`);

if (!process.argv.includes('--seeds-only')) {
  const res = await fetch(DIRECTORY_URL);
  if (!res.ok) throw new Error(`directory download failed: ${res.status}`);
  const lines = (await res.text()).trim().split('\n');
  const header = parseCsvLine(lines[0]);
  if (header.join(',') !== 'ats_vendor,company_name,board_slug,last_crawled') {
    throw new Error(`unexpected directory columns: ${header.join(',')}`);
  }
  const rows: Row[] = [];
  for (const line of lines.slice(1)) {
    const [ats, name, slug] = parseCsvLine(line);
    if ((ats === 'greenhouse' || ats === 'ashby' || ats === 'lever') && slug && name) {
      rows.push({ ats, slug, name, source: 'lastround' });
    }
  }
  console.log(`directory: ${rows.length} rows, ${await insert(rows)} added`);
}

await sql.close();
