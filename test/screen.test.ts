import { describe, expect, test } from 'bun:test';
import type { Extraction } from '../src/extraction.ts';
import { locationCountries, postingOffices } from '../src/geo.ts';
import { verifiedQuotes } from '../src/match.ts';
import { orgSizeFromCount, type Profile } from '../src/profile.ts';
import { screen as screenRole } from '../src/screen.ts';
import type { Posting } from '../src/types.ts';
import { reader } from './reader.ts';

/** Screens the way the board does: the pipeline lists the verified quotes, places the offices, and reads the location's countries. */
function screen(e: Extraction, p: Posting, profile: Profile, now?: Date) {
  const verified = new Set(verifiedQuotes(e, p));
  const offices = postingOffices(p.location, e.remote.office_cities, p.text);
  return screenRole(e, { ...p, offices, locationCountries: locationCountries(p.location) }, profile, (q) => q !== null && verified.has(q), now);
}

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
    department: null,
    ...over,
  };
}

const base: Extraction = {
  is_software_engineering_leadership: true,
  function_quote: null,
  level: 'director',
  leadership_years: { min: null, requirement: 'not_stated', quote: null },
  manages_managers: { requirement: 'not_stated', quote: null },
  required_certifications: [],
  core_stack: [],
  deliverable_centers_on_stack: false,
  deliverable_quote: null,
  remote: { type: 'fully_remote', countries: [], office_cities: [], quote: null },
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
        remote: { type: 'fully_remote', countries: ['US', 'Canada'], office_cities: [], quote: 'This role is open to candidates in the US or Canada.' },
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


  // Real case (2026-12-10): a Data Science director the model judged not software, with no quote to back it.
  test('a fail the model gives no quote for is a stretch, and says the quote is missing rather than not found', () => {
    const p = posting('Lead a team of data scientists and data science managers.');
    const s = screen(ex({ is_software_engineering_leadership: false, function_quote: null }), p, reader);
    expect(s.reasons.find((r) => r.rule === 'function')).toMatchObject({
      outcome: 'stretch',
      note: 'Not software engineering leadership (no quote given; check by hand)',
    });
  });
  test('tagged remote, text says NYC office, fails on remote', () => {
    const p = posting('This role is based in our New York City office four days a week.', { location: 'Remote' });
    const s = screen(
      ex({ remote: { type: 'hybrid', countries: ['US'], office_cities: [], quote: 'This role is based in our New York City office four days a week.' } }),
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
    const s = screen(ex({ required_certifications: [{ name: 'FDA 510(k)', kind: 'certification', quote: 'Experience bringing software through FDA 510(k) clearance is required.' }] }), p, reader);
    expect(s.verdict).toBe('fail');
  });


  test('hybrid fails when remote only; when allowed it is a label, and the office must be within reach of home', () => {
    const quote = 'This role is based in our New York City office four days a week.';
    const p = posting(quote, { location: 'New York, NY' });
    const e = ex({ remote: { type: 'hybrid', countries: ['US'], office_cities: ['New York City'], quote } });
    const hybrid: Profile = { ...reader, workplaces: ['remote', 'hybrid'] };
    expect(screen(e, p, reader).verdict).toBe('fail');
    expect(screen(e, p, hybrid).verdict).toBe('pass');
    expect(screen(e, p, hybrid).reasons.find((r) => r.rule === 'remote')).toMatchObject({ outcome: 'info', note: 'Hybrid' });
    // Real case (2026-12-11): with no home set, hybrid roles across the country passed with nothing saying the
    // distance went unchecked.
    expect(screen(e, p, hybrid).reasons.find((r) => r.rule === 'office')).toMatchObject({
      outcome: 'info',
      note: 'Office distance not checked: set your home under Work style',
    });

    const jerseyCity = { label: '07302', lat: 40.72, lon: -74.05 };
    const boston = { label: '02139', lat: 42.36, lon: -71.1 };
    expect(screen(e, p, { ...hybrid, home: jerseyCity, maxMiles: 25 }).verdict).toBe('pass');
    const far = screen(e, p, { ...hybrid, home: boston, maxMiles: 25 });
    expect(far.verdict).toBe('fail');
    expect(far.reasons.find((r) => r.rule === 'office')?.note).toMatch(/^Office in New York City, 1\d\d mi away$/);
    expect(screen(e, p, { ...hybrid, home: boston, maxMiles: 250 }).verdict).toBe('pass');
  });

  test('an office the pipeline can name is found from the posting text; one it cannot place is a stretch, not a fail', () => {
    const boston = { label: '02139', lat: 42.36, lon: -71.1 };
    const hybrid: Profile = { ...reader, workplaces: ['hybrid'], home: boston, maxMiles: 25 };
    const quote = 'You will work from our Cambridge office three days a week.';
    // The job board says only "Remote"; the posting names Cambridge, but Cambridge, MA vs. UK is ambiguous without a state.
    const e = ex({ remote: { type: 'hybrid', countries: [], office_cities: ['Cambridge, MA'], quote } });
    expect(screen(e, posting(quote, { location: 'Remote' }), hybrid).verdict).toBe('pass');
    const unknown = ex({ remote: { type: 'hybrid', countries: [], office_cities: [], quote } });
    const s = screen(unknown, posting(quote, { location: 'Remote' }), hybrid);
    expect(s.verdict).toBe('stretch');
    expect(s.reasons.find((r) => r.rule === 'office')?.note).toBe('Office location unknown (Remote), check by hand');
  });

  test('each work style is its own choice; remote status unclear stretches unless every kind is allowed', () => {
    const p = posting('You will work from our Austin office.', { location: 'Austin, TX' });
    const onsite = ex({ remote: { type: 'onsite', countries: [], office_cities: [], quote: 'You will work from our Austin office.' } });
    expect(screen(onsite, p, { ...reader, workplaces: ['remote', 'hybrid'] }).verdict).toBe('fail');
    expect(screen(onsite, p, { ...reader, workplaces: ['remote', 'hybrid', 'onsite'] }).verdict).toBe('pass');
    const unclear = ex({ remote: { type: 'unclear', countries: [], office_cities: [], quote: null } });
    expect(screen(unclear, p, reader).verdict).toBe('stretch');
    expect(screen(unclear, p, { ...reader, workplaces: ['remote', 'hybrid', 'onsite'] }).verdict).toBe('pass');
    // Hybrid only: a remote role fails; nothing picked: nothing checked.
    const remote = ex({ remote: { type: 'fully_remote', countries: [], office_cities: [], quote: 'You will work from our Austin office.' } });
    expect(screen(remote, p, { ...reader, workplaces: ['hybrid'] }).verdict).toBe('fail');
    expect(screen(onsite, p, { ...reader, workplaces: [] }).verdict).toBe('pass');
  });

  test('a required background investigation is a note unless the reader rules out clearances', () => {
    const quote = 'Must be able to pass a federal background investigation.';
    const p = posting(quote);
    const e = ex({ required_certifications: [{ name: 'federal background investigation', kind: 'clearance', quote }] });
    const s = screen(e, p, reader);
    expect(s.verdict).toBe('pass');
    expect(s.reasons.find((r) => r.rule === 'clearance')).toMatchObject({ outcome: 'info', note: 'Requires federal background investigation' });
    expect(screen(e, p, { ...reader, rejectClearances: true }).verdict).toBe('fail');
  });

  test('certifications fail only while their filter is on; non-software roles always fail (the board scope)', () => {
    const quote = 'PMP certification required.';
    const cert = ex({ required_certifications: [{ name: 'PMP', kind: 'certification', quote }] });
    expect(screen(cert, posting(quote), { ...reader, rejectCertifications: false }).verdict).toBe('pass');
    const hardware = ex({ is_software_engineering_leadership: false, function_quote: 'Lead our battery cell engineering team.' });
    const hp = posting('Lead our battery cell engineering team.');
    expect(screen(hardware, hp, reader).verdict).toBe('fail');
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
    const s = screen(ex({ remote: { type: 'fully_remote', countries: ['United Kingdom'], office_cities: [], quote: 'Remote, UK only.' } }), p, reader);
    expect(s.verdict).toBe('fail');
  });

  test('contract role is labeled, not failed', () => {
    const p = posting('This is a 6-month contract role.');
    const e = ex({ employment_type: { type: 'contract', quote: 'This is a 6-month contract role.' } });
    const s = screen(e, p, reader);
    expect(s.verdict).toBe('pass');
    expect(s.reasons.find((r) => r.rule === 'employment')).toMatchObject({ outcome: 'info', note: 'Contract' });
  });

  test('travel above 20% fails; 20% passes', () => {
    const p = posting('Up to 30% travel.\nUp to 20% travel.');
    expect(screen(ex({ travel_percent: { max: 30, quote: 'Up to 30% travel.' } }), p, reader).verdict).toBe('fail');
    expect(screen(ex({ travel_percent: { max: 20, quote: 'Up to 20% travel.' } }), p, reader).verdict).toBe('pass');
  });

  test('org size is a label, never a verdict', () => {
    const p = posting('You will lead an organization of 60 engineers.');
    // The stated number decides the size, even if the AI's bucket disagrees.
    const e = ex({ org_size: { engineers_led: 60, bucket: 'multi_team', quote: 'You will lead an organization of 60 engineers.' } });
    const s = screen(e, p, reader);
    expect(s.verdict).toBe('pass');
    expect(s.reasons.find((r) => r.rule === 'org size')).toMatchObject({ outcome: 'info', note: 'Leads an org (51-150 engineers), ~60 stated' });
  });

  test('org size from structure when no number is stated; no label when unknown', () => {
    const p = posting('You will manage four engineering managers.');
    const e = ex({ org_size: { engineers_led: null, bucket: 'org', quote: 'You will manage four engineering managers.' } });
    expect(screen(e, p, reader).reasons.find((r) => r.rule === 'org size')?.note).toBe('Leads an org (51-150 engineers)');
    expect(screen(ex({}), p, reader).reasons.find((r) => r.rule === 'org size')).toBeUndefined();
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

  // Real case (2026-12-11): a posting accepted "platform, infrastructure, or developer productivity" experience, the
  // model named the area "platform and infrastructure", and a reader with developer productivity failed.
  test("a specialty the posting accepts as an alternative counts, from the posting's own words", () => {
    const quote = 'Experience managing and developing platform, infrastructure, or developer productivity engineers.';
    const e = ex({ specialist_background: { area: 'platform and infrastructure', requirement: 'required', quote } });
    const p = posting(quote);
    expect(screen(e, p, { ...reader, knownSpecialties: ['developer productivity'] }).verdict).toBe('pass');
    expect(screen(e, p, { ...reader, knownSpecialties: ['embedded systems'] }).verdict).toBe('fail');
    // Only a quote that really is in the posting counts.
    expect(screen(e, posting('Platform engineering leadership required.'), { ...reader, knownSpecialties: ['developer productivity'] }).verdict).not.toBe('pass');
  });

  test('a rejected role focus fails; others pass', () => {
    const p = posting('You will facilitate sprint planning and SAFe PI planning.\nYou will improve cycle time and remove bottlenecks.');
    expect(screen(ex({ role_focus: 'agile_ceremony', focus_quote: 'You will facilitate sprint planning and SAFe PI planning.' }), p, { ...reader, rejectedFocus: ['agile_ceremony'] }).verdict).toBe('fail');
    expect(screen(ex({ role_focus: 'flow_and_throughput', focus_quote: 'You will improve cycle time and remove bottlenecks.' }), p, reader).verdict).toBe('pass');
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
    const canada = ex({ remote: { type: 'fully_remote', countries: ['Canada'], office_cities: [], quote: 'Remote, Canada only.' } });
    expect(screen(canada, p, reader).verdict).toBe('fail');
    expect(screen(canada, p, { ...reader, countries: ['Canada'] }).verdict).toBe('pass');
    const anywhere = ex({ remote: { type: 'fully_remote', countries: ['Anywhere'], office_cities: [], quote: 'Remote, work from anywhere.' } });
    expect(screen(anywhere, p, { ...reader, countries: ['Canada'] }).verdict).toBe('pass');
  });

  test('"US or Canada" passes for a US reader (whole-word match on "US")', () => {
    const p = posting('Open to candidates in the US or Canada.');
    const e = ex({ remote: { type: 'fully_remote', countries: ['US or Canada'], office_cities: [], quote: 'Open to candidates in the US or Canada.' } });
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
    expect(screen(usd, p, { ...reader, minComp: null }).verdict).toBe('pass');
  });

  test('an empty stack, specialty, or country list skips that check', () => {
    const text = 'You will lead the decomposition of our Ruby on Rails monolith.\nRemote, UK only.\nDeep compiler experience required.';
    const p = posting(text);
    const e = ex({
      core_stack: ['Ruby on Rails'],
      deliverable_centers_on_stack: true,
      deliverable_quote: 'You will lead the decomposition of our Ruby on Rails monolith.',
      remote: { type: 'fully_remote', countries: ['United Kingdom'], office_cities: [], quote: 'Remote, UK only.' },
      specialist_background: { area: 'compilers', requirement: 'required', quote: 'Deep compiler experience required.' },
    });
    expect(screen(e, p, reader).verdict).toBe('fail');
    expect(screen(e, p, { ...reader, knownStack: [], knownSpecialties: [], countries: [] }).verdict).toBe('pass');
  });
});

describe('verified quotes', () => {
  test('a quote of a header line the model was shown verifies, label and all', () => {
    // Real case (first Gemini run, 2026-12-10): the model quoted the prompt's header lines, not the posting text.
    const p = posting('You will lead the platform team.', { location: 'Bengaluru', workplace: 'Hybrid' });
    const e = ex({ remote: { type: 'hybrid', countries: [], office_cities: [], quote: 'Workplace (from the job board): Hybrid' }, stage_quote: 'Location: Bengaluru' });
    expect(verifiedQuotes(e, p)).toEqual(expect.arrayContaining(['Workplace (from the job board): Hybrid', 'Location: Bengaluru']));
    expect(verifiedQuotes(ex({ stage_quote: 'Workplace (from the job board): Remote' }), p)).not.toContain('Workplace (from the job board): Remote');
  });

  test('lists the quotes found in the posting, plus the title, and drops the rest', () => {
    const p = posting('We are fully remote.\nYou will lead 3 teams.');
    const e = ex({
      remote: { type: 'fully_remote', countries: [], office_cities: [], quote: 'We are  fully remote.' },
      leadership_years: { min: 5, requirement: 'required', quote: '5+ years leading teams.' },
      required_certifications: [{ name: 'PMP', kind: 'certification', quote: 'You will lead 3 teams.' }],
    });
    expect(verifiedQuotes(e, p).sort()).toEqual(['Director of Engineering', 'We are  fully remote.', 'You will lead 3 teams.']);
  });
});

// A real run: a company posted each remote manager role once per country ("Thailand", "Vietnam", "United States"),
// all copies with one text that names no country. Every copy passed for a reader hiring only in the US.
describe('where the job board says the role is posted', () => {
  const remoteNoCountry = ex({ remote: { type: 'fully_remote', countries: [], office_cities: [], quote: 'This is a fully remote role.' } });
  const text = 'This is a fully remote role. You will lead a team of engineers.';
  const fails = (location: string, e = remoteNoCountry, profile = reader) =>
    screen(e, posting(text, { location }), profile).reasons.filter((r) => r.rule === 'location' && r.outcome === 'fail');

  test('a copy posted for another country fails, quoting the job board field', () => {
    const [f] = fails('Thailand');
    expect(f.note).toBe('Posted for Thailand');
    expect(f.quote).toBe('Location (from the job board): Thailand');
    expect(f.verified).toBe(true);
    expect(screen(remoteNoCountry, posting(text, { location: 'Thailand' }), reader).verdict).toBe('fail');
  });

  test("the copy posted for the reader's country passes", () => {
    expect(fails('United States')).toEqual([]);
    expect(fails('Remote, USA')).toEqual([]);
    expect(fails('New York, NY')).toEqual([]);
  });

  test('a location that names no country or region is not judged', () => {
    for (const location of ['Remote', 'Worldwide', 'Anywhere']) expect(fails(location)).toEqual([]);
  });

  // Real cases (2026-12-11): "Remote - European Union" and "Remote - Europe" passed a US reader, because the
  // location named a region, not a country.
  test('a copy posted for a region the reader is outside fails', () => {
    for (const [location, region] of [
      ['Remote - European Union', 'European Union'],
      ['Remote - Europe', 'Europe'],
      ['EMEA', 'EMEA'],
      ['Remote, APAC', 'APAC'],
      ['LatAm (Remote)', 'Latin America'],
    ]) {
      const [f] = fails(location);
      expect(f?.note).toBe(`Posted for ${region}`);
      expect(f?.quote).toBe(`Location (from the job board): ${location}`);
    }
  });

  test("a region that includes the reader's country passes", () => {
    for (const location of ['Remote - North America', 'Americas', 'US or Europe', 'Remote (US, EU)']) expect(fails(location)).toEqual([]);
    const inGermany = { ...reader, countries: ['Germany'] };
    expect(fails('Remote - Europe', remoteNoCountry, inGermany)).toEqual([]);
    expect(fails('EMEA', remoteNoCountry, inGermany)).toEqual([]);
    expect(fails('Remote - North America', remoteNoCountry, inGermany)).toHaveLength(1);
  });

  test('US states named like countries stay in the US', () => {
    expect(fails('Atlanta, Georgia')).toEqual([]);
    expect(fails('Albuquerque, New Mexico')).toEqual([]);
  });

  test("the posting's own words decide when they name countries", () => {
    const usInText = ex({ remote: { type: 'fully_remote', countries: ['US'], office_cities: [], quote: 'This is a fully remote role.' } });
    expect(fails('Thailand', usInText)).toEqual([]);
  });

  // Real case (2026-12-11): a company posted one role for Brazil and one for Argentina and Uruguay. The model gave the
  // second the first one's country and quote, so the quote didn't verify and the role landed in Stretch.
  test("when the posting's countries rest on a quote that isn't there, the job board location decides", () => {
    const wrongCopy = ex({
      remote: { type: 'fully_remote', countries: ['Brazil'], office_cities: [], quote: 'Title: Engineering Manager (BR based only)' },
    });
    const copyText = 'Engineering Manager (AR/UY based only). This is a fully remote role.';
    const located = (location: string) => screen(wrongCopy, posting(copyText, { location }), reader).reasons.filter((r) => r.rule === 'location');
    const [f] = located('Argentina/Uruguay (Remote)');
    expect(f.outcome).toBe('fail');
    expect(f.note).toBe('Posted for Argentina, Uruguay');
    expect(located('Remote, United States')).toEqual([]);
    // With nothing on the job board to go by, it stays a check by hand.
    expect(located('Remote').map((r) => r.outcome)).toEqual(['stretch']);
  });

  test('a reader with no countries, or only region words, is not judged on the job board location', () => {
    expect(fails('Thailand', remoteNoCountry, { ...reader, countries: [] })).toEqual([]);
    expect(fails('Thailand', remoteNoCountry, { ...reader, countries: ['Europe', 'EMEA'] })).toEqual([]);
  });
});
