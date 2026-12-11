/**
 * The LastRound AI ATS company directory (CC BY 4.0, Aug 2026 snapshot, ~9.9k boards).
 * Attribution required for public use: LastRound AI, https://datahub.io/lastroundai-hiring-data/lastroundai-hiring-data
 */
import type { Ats } from './types.ts';

export const DIRECTORY_URL =
  'https://datahub.io/lastroundai-hiring-data/lastroundai-hiring-data/_r/-/ats-directory/lastroundai-ats-company-directory-2026-08.csv';

export interface DirectoryRow {
  ats: Ats;
  slug: string;
  name: string;
}

/**
 * ATS vendors' demo, sandbox, and test boards, which the directory lists alongside real companies ("leverdemo",
 * "ashby-embed-demo-org", "imcsandbox33", "testboard"). Checked against the whole 2026-08 directory: it matches those
 * 24 boards and no real company. The same pattern is in the migration that turned off the ones already imported.
 */
export const DEMO_BOARD = /(sandbox[0-9]*|demo(-?[0-9]+)?|test(er|ing|board|company)?[0-9]*)$|^example|^ashby-embed-demo/;
export const isDemoBoard = (slug: string) => DEMO_BOARD.test(slug);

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

/** The directory CSV to rows for the vendors this board reads, without demo boards. Throws if the columns change. */
export function parseDirectory(csv: string): DirectoryRow[] {
  const lines = csv.trim().split(/\r?\n/);
  const header = parseCsvLine(lines[0]);
  if (header.join(',') !== 'ats_vendor,company_name,board_slug,last_crawled') {
    throw new Error(`unexpected directory columns: ${header.join(',')}`);
  }
  const rows: DirectoryRow[] = [];
  for (const line of lines.slice(1)) {
    const [ats, name, slug] = parseCsvLine(line);
    if ((ats === 'greenhouse' || ats === 'ashby' || ats === 'lever') && slug && name && !isDemoBoard(slug)) {
      rows.push({ ats, slug, name });
    }
  }
  return rows;
}
