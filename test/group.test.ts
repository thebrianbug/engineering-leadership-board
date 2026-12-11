import { describe, expect, test } from 'bun:test';
import { type Groupable, groupRoles, inCountries } from '../src/group.ts';

type Item = Groupable & { location: string; offices: { country?: string }[] };
const item = (over: Partial<Item>): Item => ({
  company: 'Example Co',
  title: 'Engineering Manager',
  verdict: 'fail',
  score: 0,
  firstSeen: '2026-12-10',
  location: 'Somewhere',
  offices: [],
  ...over,
});

describe('groupRoles', () => {
  // A real run: one company posted each of its 6 manager roles separately in 13 countries, 78 board rows.
  test('one company, six titles, thirteen countries: six rows', () => {
    const countries = ['China', 'Hong Kong', 'India', 'Indonesia', 'Japan', 'Korea', 'Malaysia', 'Philippines', 'Singapore', 'Taiwan', 'Thailand', 'Australia', 'Vietnam'];
    const titles = ['Engineering Manager', 'Engineering Manager - Payments App', 'Engineering Manager - Email App', 'Engineering Manager - Trading App', 'Engineering Manager - Travel App', 'Engineering Manager - Wealth App'];
    const items = titles.flatMap((title) => countries.map((location) => item({ title, location })));
    const groups = groupRoles(items);
    expect(items).toHaveLength(78);
    expect(groups).toHaveLength(6);
    for (const g of groups) expect(g.others).toHaveLength(12);
  });

  test('the row leads with the posting that fits best: pass, then stretch, then fail', () => {
    const [g] = groupRoles([
      item({ location: 'Singapore', verdict: 'fail', score: 5 }),
      item({ location: 'Remote, US', verdict: 'pass', score: 1 }),
      item({ location: 'Toronto', verdict: 'stretch', score: 3 }),
    ]);
    expect(g.lead.location).toBe('Remote, US');
    expect(g.others.map((o) => o.location)).toEqual(['Toronto', 'Singapore']);
  });

  test('case and spacing in a title do not split a role; a different company or title does', () => {
    const groups = groupRoles([
      item({ title: 'Engineering Manager' }),
      item({ title: ' engineering  manager ' }),
      item({ title: 'Senior Engineering Manager' }),
      item({ company: 'Other Co' }),
    ]);
    expect(groups.map((g) => 1 + g.others.length).sort()).toEqual([1, 1, 2]);
  });

  test('a role posted in a new city today counts as new', () => {
    const [g] = groupRoles([item({ firstSeen: '2026-12-01', verdict: 'pass' }), item({ firstSeen: '2026-12-11' })]);
    expect(g.lead.firstSeen).toBe('2026-12-01');
    expect(g.firstSeen).toBe('2026-12-11');
  });

  test('roles sort by their best posting, then newest', () => {
    const groups = groupRoles([
      item({ title: 'A', score: 1, firstSeen: '2026-12-11' }),
      item({ title: 'B', score: 2, firstSeen: '2026-12-01' }),
      item({ title: 'C', score: 1, firstSeen: '2026-12-05' }),
    ]);
    expect(groups.map((g) => g.lead.title)).toEqual(['B', 'A', 'C']);
  });
});

// The United States choice in the country picker, as the board stores it.
const US = ['United States', 'US', 'USA', 'U.S.', 'North America', 'Americas'];

describe('inCountries', () => {
  test('the job board location names a picked country', () => {
    expect(inCountries({ location: 'Remote, USA', offices: [] }, US)).toBe(true);
    expect(inCountries({ location: 'Remote - North America', offices: [] }, US)).toBe(true);
    expect(inCountries({ location: 'Singapore', offices: [] }, US)).toBe(false);
  });
  test('an office placed in a picked country, when the location names only a city', () => {
    expect(inCountries({ location: 'San Francisco', offices: [{ country: 'US' }] }, US)).toBe(true);
    expect(inCountries({ location: 'Berlin', offices: [{ country: 'DE' }] }, US)).toBe(false);
    expect(inCountries({ location: 'San Francisco', offices: [{}] }, US)).toBe(false);
  });
  test('no countries picked: nothing is preferred', () => {
    expect(inCountries({ location: 'Remote, USA', offices: [{ country: 'US' }] }, [])).toBe(false);
  });
});

describe('groupRoles with a country preference', () => {
  const prefer = (i: Item) => inCountries(i, US);

  // Every copy of a role shares one text, so every copy gets the same verdict: the location picks the lead.
  test('equal verdicts: the copy in the reader\'s countries leads, whatever the score', () => {
    const [g] = groupRoles(
      [item({ location: 'Singapore', score: 9 }), item({ location: 'New York', offices: [{ country: 'US' }], score: 1 }), item({ location: 'Tokyo' })],
      prefer,
    );
    expect(g.lead.location).toBe('New York');
  });

  test('a better verdict still wins over the reader\'s countries', () => {
    const [g] = groupRoles([item({ location: 'Remote, USA' }), item({ location: 'Anywhere', verdict: 'pass' })], prefer);
    expect(g.lead.location).toBe('Anywhere');
  });

  test('the other locations list the reader\'s countries first too', () => {
    const [g] = groupRoles(
      [item({ location: 'Remote, USA', verdict: 'pass' }), item({ location: 'Singapore', score: 5 }), item({ location: 'Austin', offices: [{ country: 'US' }] })],
      prefer,
    );
    expect(g.others.map((o) => o.location)).toEqual(['Austin', 'Singapore']);
  });
});
