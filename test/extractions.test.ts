/**
 * Real model extractions of public postings (test/fixtures/extractions.json), run through everything after the model:
 * the schema, quote checks, office placement, and the screen. No model calls: refresh with `bun run capture-extractions`
 * when the prompt or schema changes, then `bun test --update-snapshots`, and read the verdict diff before committing.
 */
import { describe, expect, test } from 'bun:test';
import { Extraction } from '../src/extraction.ts';
import { locationCountries, postingOffices } from '../src/geo.ts';
import { quotesIn, verifiedQuotes } from '../src/match.ts';
import type { Profile } from '../src/profile.ts';
import { screen } from '../src/screen.ts';
import type { Posting } from '../src/types.ts';
import fixtures from './fixtures/extractions.json';
import { reader } from './reader.ts';

const NOW = new Date('2026-12-10T12:00:00Z');
const boston = { label: '02139', lat: 42.36, lon: -71.1 };
const readers: Record<string, Profile> = {
  neutral: reader,
  'hybrid near Boston': { ...reader, workplaces: ['remote', 'hybrid', 'onsite'], home: boston, maxMiles: 25 },
};

describe.each(fixtures as { posting: Posting; model: string; extraction: unknown }[])('$posting.title', ({ posting, extraction }) => {
  test('still fits the extraction schema (if not, recapture)', () => {
    expect(Extraction.safeParse(extraction).success).toBe(true);
  });
  const e = Extraction.parse(extraction);
  const verified = new Set(verifiedQuotes(e, posting));
  const role = {
    ...posting,
    offices: postingOffices(posting.location, e.remote.office_cities, posting.text),
    locationCountries: locationCountries(posting.location),
  };

  test('most quotes are found in the posting', () => {
    const quotes = [...new Set(quotesIn(e))];
    const missing = quotes.filter((q) => !verified.has(q));
    expect(missing.length).toBeLessThanOrEqual(Math.floor(quotes.length / 5));
  });

  test.each(Object.entries(readers))('verdict for the %s reader', (_, profile) => {
    const s = screen(e, role, profile, (q) => q !== null && verified.has(q), NOW);
    // A fail must rest on a quote that's really in the posting, or on a fact from code (quote null, verified).
    for (const r of s.reasons) if (r.outcome === 'fail') expect(r.verified).toBe(true);
    expect({ verdict: s.verdict, reasons: s.reasons.map((r) => `${r.outcome}: ${r.rule}: ${r.note}`) }).toMatchSnapshot();
  });
});
