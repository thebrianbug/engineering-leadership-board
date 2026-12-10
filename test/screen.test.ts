import { describe, expect, test } from 'bun:test';
import type { Extraction } from '../src/extract.ts';
import { orgSizeFromCount } from '../src/profile.ts';
import { screen } from '../src/screen.ts';
import type { Posting } from '../src/types.ts';
import { reader } from './reader.ts';

/**
 * Hand-written fixtures modeled on real postings judged by hand on 2026-12-09, screened with the example profile.
 * Posting text is abbreviated; extractions are what a correct AI read should produce.
 */

function posting(text: string, over: Partial<Posting> = {}): Posting {
  return {
    id: 'test:x:1',
    companyId: 1,
    companyName: 'Test Co',
    title: 'Director of Engineering',
    location: 'Remote',
    workplace: null,
    url: 'https://example.com',
    comp: null,
    text,
    postedAt: null,
    ...over,
  };
}

const base: Extraction = {
  is_software_engineering_leadership: true,
  function_quote: null,
  level: 'director',
  leadership_years: { min: null, requirement: 'not_stated', quote: null },
  total_years: { min: null, quote: null },
  manages_managers: { requirement: 'not_stated', quote: null },
  required_certifications: [],
  core_stack: [],
  deliverable_centers_on_stack: false,
  deliverable_quote: null,
  remote: { type: 'fully_remote', countries: [], quote: null },
  comp: { min: null, max: null, currency: null, quote: null },
  company_stage: 'unknown',
  stage_quote: null,
  domain: null,
  ai_product: false,
  domain_quote: null,
  employment_type: { type: 'full_time', quote: null },
  travel_percent: { max: null, quote: null },
  org_size: { engineers_led: null, bucket: 'unknown', quote: null },
  specialist_background: { area: null, requirement: 'not_stated', quote: null },
  role_focus: 'people_and_delivery',
  focus_quote: null,
  languages_plus: [],
};

const ex = (over: Partial<Extraction>): Extraction => ({ ...base, ...over });

describe('screen', () => {
  test('remote Director, AI for freight logistics, passes', () => {
    const p = posting(
      'This role is open to candidates in the US or Canada.\nYou have 4+ years managing engineering teams.\nWe build AI systems for freight logistics.',
      { companyName: 'Logistics AI Co', location: 'US or Canada' },
    );
    const s = screen(
      ex({
        leadership_years: { min: 4, requirement: 'required', quote: 'You have 4+ years managing engineering teams.' },
        remote: { type: 'fully_remote', countries: ['US', 'Canada'], quote: 'This role is open to candidates in the US or Canada.' },
        domain: 'freight logistics',
        ai_product: true,
        domain_quote: 'We build AI systems for freight logistics.',
      }),
      p,
      reader,
    );
    expect(s.verdict).toBe('pass');
    expect(s.score).toBeGreaterThan(2);
  });

  test('VP Engineering at a lithium miner fails on function', () => {
    const p = posting('You will oversee process engineering at our lithium extraction plant.');
    const s = screen(
      ex({ is_software_engineering_leadership: false, function_quote: 'You will oversee process engineering at our lithium extraction plant.', level: 'vp' }),
      p,
      reader,
    );
    expect(s.verdict).toBe('fail');
    expect(s.reasons.find((r) => r.rule === 'function')?.verified).toBe(true);
  });

  test('tagged remote, text says NYC office, fails on remote', () => {
    const p = posting('This role is based in our New York City office four days a week.', { location: 'Remote' });
    const s = screen(
      ex({ remote: { type: 'hybrid', countries: ['US'], quote: 'This role is based in our New York City office four days a week.' } }),
      p,
      reader,
    );
    expect(s.verdict).toBe('fail');
  });

  test('deliverable centers on a Rails monolith, fails on stack', () => {
    const p = posting('You will lead the decomposition of our Ruby on Rails monolith.');
    const s = screen(
      ex({ core_stack: ['Ruby on Rails'], deliverable_centers_on_stack: true, deliverable_quote: 'You will lead the decomposition of our Ruby on Rails monolith.' }),
      p,
      reader,
    );
    expect(s.verdict).toBe('fail');
  });

  test('deliverable on a known stack (Node.js, AWS) does not fail', () => {
    const p = posting('You will lead the migration of our Node.js services to AWS Lambda.');
    const s = screen(
      ex({ core_stack: ['Node.js', 'AWS Lambda'], deliverable_centers_on_stack: true, deliverable_quote: 'You will lead the migration of our Node.js services to AWS Lambda.' }),
      p,
      reader,
    );
    expect(s.verdict).toBe('pass');
  });

  test('VP at a public company with 10+ years leading fails', () => {
    const p = posting('10+ years of engineering leadership experience.\nWe are a publicly traded company.');
    const s = screen(
      ex({
        level: 'vp',
        leadership_years: { min: 10, requirement: 'required', quote: '10+ years of engineering leadership experience.' },
        company_stage: 'public',
        stage_quote: 'We are a publicly traded company.',
      }),
      p,
      reader,
    );
    expect(s.verdict).toBe('fail');
    expect(s.reasons.filter((r) => r.outcome === 'fail').map((r) => r.rule)).toEqual(['leadership years', 'level × stage']);
  });

  test('6+ years leading is a stretch, not a fail', () => {
    const p = posting('6+ years leading engineering teams.');
    const s = screen(ex({ leadership_years: { min: 6, requirement: 'required', quote: '6+ years leading engineering teams.' } }), p, reader);
    expect(s.verdict).toBe('stretch');
  });

  test('managing managers required fails; preferred passes', () => {
    const p = posting('Experience managing managers is required.\nExperience leading leaders is a plus.');
    expect(screen(ex({ manages_managers: { requirement: 'required', quote: 'Experience managing managers is required.' } }), p, reader).verdict).toBe('fail');
    expect(screen(ex({ manages_managers: { requirement: 'preferred', quote: 'Experience leading leaders is a plus.' } }), p, reader).verdict).toBe('pass');
  });

  test('required FDA certification fails', () => {
    const p = posting('Experience bringing software through FDA 510(k) clearance is required.');
    const s = screen(ex({ required_certifications: [{ name: 'FDA 510(k)', quote: 'Experience bringing software through FDA 510(k) clearance is required.' }] }), p, reader);
    expect(s.verdict).toBe('fail');
  });

  test('a fail whose quote is not in the posting drops to stretch', () => {
    const p = posting('We are a remote-first team.');
    const s = screen(ex({ manages_managers: { requirement: 'required', quote: 'You must manage managers.' } }), p, reader);
    expect(s.verdict).toBe('stretch');
    expect(s.reasons[0].note).toContain('check by hand');
  });

  test('VP at an early-stage startup passes; at growth stage stretches', () => {
    const p = posting('We are a seed-stage startup.\nWe just raised our Series C.');
    expect(screen(ex({ level: 'vp', company_stage: 'early', stage_quote: 'We are a seed-stage startup.' }), p, reader).verdict).toBe('pass');
    expect(screen(ex({ level: 'vp', company_stage: 'growth', stage_quote: 'We just raised our Series C.' }), p, reader).verdict).toBe('stretch');
  });

  test('remote limited to the UK fails on location', () => {
    const p = posting('Remote, UK only.');
    const s = screen(ex({ remote: { type: 'fully_remote', countries: ['United Kingdom'], quote: 'Remote, UK only.' } }), p, reader);
    expect(s.verdict).toBe('fail');
  });

  test('contract role is labeled, not failed; fails only with fullTimeOnly', () => {
    const p = posting('This is a 6-month contract role.');
    const e = ex({ employment_type: { type: 'contract', quote: 'This is a 6-month contract role.' } });
    const s = screen(e, p, reader);
    expect(s.verdict).toBe('pass');
    expect(s.reasons.find((r) => r.rule === 'employment')).toMatchObject({ outcome: 'info', note: 'Contract' });
    expect(screen(e, p, { ...reader, fullTimeOnly: true }).verdict).toBe('fail');
  });

  test('travel above 20% fails; 20% passes', () => {
    const p = posting('Up to 30% travel.\nUp to 20% travel.');
    expect(screen(ex({ travel_percent: { max: 30, quote: 'Up to 30% travel.' } }), p, reader).verdict).toBe('fail');
    expect(screen(ex({ travel_percent: { max: 20, quote: 'Up to 20% travel.' } }), p, reader).verdict).toBe('pass');
  });

  test('org size is labeled by default; a stretch only above orgSizeMax', () => {
    const p = posting('You will lead an organization of 60 engineers.');
    // The stated number decides the size, even if the AI's bucket disagrees.
    const e = ex({ org_size: { engineers_led: 60, bucket: 'multi_team', quote: 'You will lead an organization of 60 engineers.' } });
    const s = screen(e, p, reader);
    expect(s.verdict).toBe('pass');
    expect(s.reasons.find((r) => r.rule === 'org size')).toMatchObject({ outcome: 'info', note: 'Leads an org (51-150 engineers), ~60 stated' });
    expect(screen(e, p, { ...reader, orgSizeMax: 'multi_team' }).verdict).toBe('stretch');
    expect(screen(e, p, { ...reader, orgSizeMax: 'org' }).verdict).toBe('pass');
  });

  test('org size from structure when no number is stated', () => {
    const p = posting('You will manage four engineering managers.');
    const e = ex({ org_size: { engineers_led: null, bucket: 'org', quote: 'You will manage four engineering managers.' } });
    expect(screen(e, p, { ...reader, orgSizeMax: 'multi_team' }).verdict).toBe('stretch');
    expect(screen(ex({}), p, { ...reader, orgSizeMax: 'team' }).reasons.find((r) => r.rule === 'org size')).toBeUndefined();
  });

  test('size boundaries', () => {
    expect(orgSizeFromCount(15)).toBe('team');
    expect(orgSizeFromCount(16)).toBe('multi_team');
    expect(orgSizeFromCount(50)).toBe('multi_team');
    expect(orgSizeFromCount(150)).toBe('org');
    expect(orgSizeFromCount(151)).toBe('large_org');
  });

  test('required ML research background fails; data infrastructure does not', () => {
    const p = posting('PhD and publications in machine learning research required.\nExperience building data infrastructure required.');
    expect(
      screen(ex({ specialist_background: { area: 'ML research', requirement: 'required', quote: 'PhD and publications in machine learning research required.' } }), p, reader).verdict,
    ).toBe('fail');
    expect(
      screen(ex({ specialist_background: { area: 'data infrastructure', requirement: 'required', quote: 'Experience building data infrastructure required.' } }), p, reader).verdict,
    ).toBe('pass');
  });

  test('a rejected role focus fails; others pass', () => {
    const p = posting('You will facilitate sprint planning and SAFe PI planning.\nYou will improve cycle time and remove bottlenecks.');
    expect(screen(ex({ role_focus: 'agile_ceremony', focus_quote: 'You will facilitate sprint planning and SAFe PI planning.' }), p, { ...reader, rejectedFocus: ['agile_ceremony'] }).verdict).toBe('fail');
    expect(screen(ex({ role_focus: 'flow_and_throughput', focus_quote: 'You will improve cycle time and remove bottlenecks.' }), p, reader).verdict).toBe('pass');
  });

  test('A profile language wanted raises the score', () => {
    const p = posting('German is a plus.');
    const plain = screen(ex({}), p, reader).score;
    const withLanguage = screen(ex({ languages_plus: [{ language: 'German', quote: 'German is a plus.' }] }), p, reader).score;
    expect(withLanguage).toBeGreaterThan(plain);
  });

  test('a posting older than 60 days ranks lower and is labeled', () => {
    const now = new Date('2026-12-09');
    const fresh = screen(ex({}), posting('x', { postedAt: '2026-12-01' }), reader, now);
    const stale = screen(ex({}), posting('x', { postedAt: '2026-09-01' }), reader, now);
    expect(stale.score).toBeLessThan(fresh.score);
    expect(stale.reasons.find((r) => r.rule === 'age')?.outcome).toBe('info');
  });

  test('minComp, when set, makes a low posted max a stretch', () => {
    const p = posting('$140,000 - $160,000');
    const e = ex({ comp: { min: 140000, max: 160000, currency: 'USD', quote: '$140,000 - $160,000' } });
    expect(screen(e, p, reader).verdict).toBe('pass');
    expect(screen(e, p, { ...reader, minComp: 170000 }).verdict).toBe('stretch');
  });

  test('quotes match across whitespace and curly punctuation', () => {
    const p = posting('You’ll   lead a team of 8–12 engineers.');
    const s = screen(ex({ leadership_years: { min: 3, requirement: 'required', quote: "You'll lead a team of 8-12 engineers." } }), p, reader);
    expect(s.reasons[0].verified).toBe(true);
  });
});

describe('screen follows the reader profile', () => {
  test('leadership-years thresholds move with the reader’s own years', () => {
    const p = posting('8+ years leading engineering teams.');
    const e = ex({ leadership_years: { min: 8, requirement: 'required', quote: '8+ years leading engineering teams.' } });
    expect(screen(e, p, reader).verdict).toBe('fail'); // 4 years: 8 is more than 3.5 past
    expect(screen(e, p, { ...reader, leadershipYears: 5 }).verdict).toBe('stretch');
    expect(screen(e, p, { ...reader, leadershipYears: 7 }).verdict).toBe('pass');
  });

  test('countries come from the profile; "anywhere" always counts', () => {
    const p = posting('Remote, Canada only.\nRemote, work from anywhere.');
    const canada = ex({ remote: { type: 'fully_remote', countries: ['Canada'], quote: 'Remote, Canada only.' } });
    expect(screen(canada, p, reader).verdict).toBe('fail');
    expect(screen(canada, p, { ...reader, countries: ['Canada'] }).verdict).toBe('pass');
    const anywhere = ex({ remote: { type: 'fully_remote', countries: ['Anywhere'], quote: 'Remote, work from anywhere.' } });
    expect(screen(anywhere, p, { ...reader, countries: ['Canada'] }).verdict).toBe('pass');
  });

  test('"US or Canada" passes for a US reader (whole-word match on "US")', () => {
    const p = posting('Open to candidates in the US or Canada.');
    const e = ex({ remote: { type: 'fully_remote', countries: ['US or Canada'], quote: 'Open to candidates in the US or Canada.' } });
    expect(screen(e, p, reader).verdict).toBe('pass');
  });

  test('a rejected level fails, quoting the title (before, a null quote dropped SVP to stretch)', () => {
    const p = posting('Lead our engineering organization.', { title: 'SVP, Engineering' });
    const s = screen(ex({ level: 'svp' }), p, reader);
    expect(s.verdict).toBe('fail');
    expect(s.reasons.find((r) => r.rule === 'level × stage')).toMatchObject({ outcome: 'fail', verified: true });
  });

  test('executive stages come from the profile', () => {
    const p = posting('We just raised our Series C.');
    const e = ex({ level: 'vp', company_stage: 'growth', stage_quote: 'We just raised our Series C.' });
    expect(screen(e, p, reader).verdict).toBe('stretch');
    expect(screen(e, p, { ...reader, executiveStages: { pass: ['early', 'growth'], stretch: [] } }).verdict).toBe('pass');
    expect(screen(e, p, { ...reader, executiveStages: { pass: ['early'], stretch: [] } }).verdict).toBe('fail');
  });

  test('a niche ranks higher; with nicheAiOnly, only when the product is AI', () => {
    const p = posting('We build software for freight carriers.');
    const plain = screen(ex({}), p, reader).score;
    const nonAi = ex({ domain: 'freight logistics', ai_product: false, domain_quote: 'We build software for freight carriers.' });
    expect(screen(nonAi, p, reader).score).toBeGreaterThan(plain);
    expect(screen(nonAi, p, { ...reader, nicheAiOnly: true }).score).toBe(plain);
    expect(screen({ ...nonAi, ai_product: true }, p, { ...reader, nicheAiOnly: true }).score).toBeGreaterThan(plain);
  });

  test('pay is compared only in the profile currency', () => {
    const p = posting('€90,000 - €110,000\n$140,000 - $160,000');
    const eur = ex({ comp: { min: 90000, max: 110000, currency: 'EUR', quote: '€90,000 - €110,000' } });
    const usd = ex({ comp: { min: 140000, max: 160000, currency: 'USD', quote: '$140,000 - $160,000' } });
    const floor = { ...reader, minComp: 150000 };
    expect(screen(eur, p, floor).verdict).toBe('pass'); // not compared: different currency
    expect(screen(usd, p, { ...floor, minComp: 170000 }).verdict).toBe('stretch');
    expect(screen(eur, p, { ...reader, targetComp: 100000 }).score).toBe(screen(ex({}), p, reader).score);
    expect(screen(usd, p, { ...reader, targetComp: 150000 }).score).toBeGreaterThan(screen(ex({}), p, reader).score);
  });
});
