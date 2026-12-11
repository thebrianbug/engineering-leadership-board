import { describe, expect, test } from 'bun:test';
import { type Groupable, groupRoles } from '../src/group.ts';

type Item = Groupable & { location: string };
const item = (over: Partial<Item>): Item => ({
  company: 'Example Co',
  title: 'Engineering Manager',
  verdict: 'fail',
  score: 0,
  firstSeen: '2026-12-10',
  location: 'Somewhere',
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
