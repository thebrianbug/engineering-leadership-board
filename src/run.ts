/**
 * Daily run: fetch every watched board → keep leadership titles → store/diff → AI extraction for
 * new or changed postings. Screening happens in the board, in each reader's browser.
 *
 * Flags:
 *   --batch=N        besides seeds and companies with open roles, check N more, longest unchecked first (default 500)
 *   --max-extract=N  cap AI calls this run (default 450, under the Gemini free tier's 500 a day), the cost brake
 *   --max-minutes=N  stop starting new model calls N minutes after the run began (default 20, inside the CI job's
 *                    timeout); the rest wait for the next run
 *   --no-extract     fetch and store only
 *   --no-fetch       read waiting postings only (the frequent CI job; see .github/workflows/read-postings.yml)
 *
 * EXTRACT_RPM (optional, default 14) allows that many model call starts in any 60 seconds, under the free tier's 15:
 * a small batch starts at once, a long run waits only when the window is full. Raise it on a paid tier.
 * EXTRA_TITLE_FAMILIES (comma-separated, optional) adds title phrases for the prefilter to keep.
 * PRIORITY_COUNTRIES (comma-separated codes or names, optional, e.g. "US,Canada") has the model read roles in those
 * countries first. Order only: roles elsewhere are still read, later.
 */
import { parseArgs } from 'node:util';
import { sql } from './db.ts';
import { API_KEY, extract, isAccountFailure, isPermanentFailure, MODEL, perMinuteLimitWaitMs } from './extract.ts';
import type { Extraction } from './extraction.ts';
import { countryCode } from './countries.ts';
import { locationCountries, postingOffices } from './geo.ts';
import { verifiedQuotes } from './match.ts';
import { BoardGoneError, fetchBoard, mapLimit, pacer } from './sources.ts';
import { sha256 } from './text.ts';
import { isLeadershipTitle, roleFunction } from './titles.ts';
import type { Company, Posting } from './types.ts';

const startedAt = Date.now();
const { values: opts } = parseArgs({
  options: {
    batch: { type: 'string', default: '500' },
    'max-extract': { type: 'string', default: '450' },
    'max-minutes': { type: 'string', default: '20' },
    'no-extract': { type: 'boolean', default: false },
    'no-fetch': { type: 'boolean', default: false },
  },
});
const extraTitleFamilies = (process.env.EXTRA_TITLE_FAMILIES ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const priorityCountries = (process.env.PRIORITY_COUNTRIES ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)
  .map((s) => {
    const code = countryCode(s);
    if (!code) throw new Error(`PRIORITY_COUNTRIES: unknown country "${s}" (use a code like US or a name like Canada)`);
    return code;
  });
/** 0: the location names a priority country; 1: it names none (or none are set); 2: it names only other countries. */
function regionRank(location: string): number {
  if (priorityCountries.length === 0) return 1;
  const countries = locationCountries(location);
  if (countries.length === 0) return 1;
  return countries.some((c) => priorityCountries.includes(c)) ? 0 : 2;
}
const positiveInt = (name: string, v: string) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) throw new Error(`--${name} must be a whole number (got ${v})`);
  return n;
};
const batchSize = positiveInt('batch', opts.batch);
const maxExtract = positiveInt('max-extract', opts['max-extract']);
const deadline = startedAt + positiveInt('max-minutes', opts['max-minutes']) * 60_000;
const extractRpm = Number(process.env.EXTRACT_RPM || 14);
if (!(extractRpm > 0)) throw new Error(`EXTRACT_RPM must be a positive number (got ${process.env.EXTRACT_RPM})`);

// 1. Fetch. Every run checks the seeds and every company with open leadership roles (so changes and closings are
// caught), plus a batch of the others, longest unchecked first: repeated runs sweep the directory a batch at a time.
// --no-fetch skips this step (an empty list), for the frequent reading runs.
const noFetch = opts['no-fetch'];
const watched = noFetch ? [] : (await sql`
  select id, ats, slug, name from companies c
  where active and (source = 'seed' or exists (
    select 1 from postings p where p.company_id = c.id and p.closed_on is null and p.skipped_reason is null))
  order by (source = 'seed') desc, id`) as Company[];
const batch = noFetch ? [] : (await sql`
  select id, ats, slug, name from companies c
  where active and source <> 'seed' and not exists (
    select 1 from postings p where p.company_id = c.id and p.closed_on is null and p.skipped_reason is null)
  order by last_checked nulls first, id
  limit ${batchSize}`) as Company[];
const companies = [...watched, ...batch];
if (!noFetch) {
  const [{ unchecked }] = await sql`select count(*)::int as unchecked from companies where active and last_checked is null`;
  console.log(`fetching ${companies.length} boards (${watched.length} watched, a batch of ${batch.length}; ${unchecked} never checked)…`);
}

const results = await mapLimit(companies, 20, fetchBoard);
const okIds: number[] = [];
const goneIds: number[] = [];
let kept = 0;
let errors = 0;

for (const [i, r] of results.entries()) {
  const c = companies[i];
  if (r.status === 'rejected') {
    if (r.reason instanceof BoardGoneError) goneIds.push(c.id);
    else errors++;
    continue;
  }
  okIds.push(c.id);
  // The whole board, not just leadership roles: how many engineering jobs a company has open ranks its postings.
  const engineeringJobs = r.value.filter((p) => roleFunction(p.title, p.department) === 'engineering').length;
  await sql`update companies set open_jobs = ${r.value.length}, engineering_jobs = ${engineeringJobs} where id = ${c.id}`;
  const rows = r.value
    .filter((p) => isLeadershipTitle(p.title, extraTitleFamilies))
    .map((p) => ({
      id: p.id,
      company_id: p.companyId,
      title: p.title,
      location: p.location,
      workplace: p.workplace,
      url: p.url,
      comp: p.comp,
      text: p.text,
      text_hash: sha256(p.text),
      posted_at: p.postedAt,
      department: p.department,
      role_function: roleFunction(p.title, p.department),
      region_rank: regionRank(p.location),
      location_countries: locationCountries(p.location),
      skipped_reason: null,
    }));
  kept += rows.length;
  // Postings stored before the title filter tightened: skipped, so the model never reads them and the board hides them.
  const dropped = r.value.filter((p) => !isLeadershipTitle(p.title, extraTitleFamilies)).map((p) => p.id);
  if (dropped.length) {
    await sql`update postings set skipped_reason = 'title' where id in ${sql(dropped)} and skipped_reason is null`;
  }
  if (rows.length) {
    await sql`
      insert into postings ${sql(rows)}
      on conflict (id) do update set
        title = excluded.title, location = excluded.location, workplace = excluded.workplace,
        url = excluded.url, comp = excluded.comp, text = excluded.text, text_hash = excluded.text_hash,
        department = excluded.department, role_function = excluded.role_function, region_rank = excluded.region_rank,
        location_countries = excluded.location_countries, skipped_reason = excluded.skipped_reason, last_seen = current_date, closed_on = null`;
  }
}

if (companies.length) await sql`update companies set last_checked = current_date where id in ${sql(companies.map((c) => c.id))}`;
if (okIds.length) await sql`update companies set last_ok = current_date, fail_count = 0 where id in ${sql(okIds)}`;
if (goneIds.length) {
  await sql`update companies set fail_count = fail_count + 1 where id in ${sql(goneIds)}`;
  await sql`update companies set active = false where fail_count >= 3`;
}

// 2. Close postings missing from a board that fetched fine today
if (!noFetch) {
  const closed = await sql`
    update postings set closed_on = current_date
    where closed_on is null and last_seen < current_date
      and company_id in (select id from companies where last_ok = current_date)`;
  console.log(`boards ok ${okIds.length}, gone ${goneIds.length}, errors ${errors}; leadership postings seen ${kept}; closed ${closed.count}`);
}

// 3. Extract new or changed postings (the only step that costs money)
type Row = {
  id: string;
  company_name: string;
  title: string;
  location: string;
  workplace: string | null;
  url: string;
  comp: string | null;
  text: string;
  text_hash: string;
  posted_at: string | null;
  company_id: number;
  department: string | null;
};
const toPosting = (r: Row): Posting => ({
  id: r.id,
  companyId: r.company_id,
  companyName: r.company_name,
  title: r.title,
  location: r.location,
  workplace: r.workplace,
  url: r.url,
  comp: r.comp,
  text: r.text,
  postedAt: r.posted_at,
  department: r.department,
});

// GEMINI_API_KEY, or EXTRACT_API_KEY for another provider.
const hasKey = !!API_KEY;
if (!opts['no-extract'] && !hasKey) {
  console.warn('No model API key, so no postings were read. Set GEMINI_API_KEY in .env (see the README).');
}

/**
 * The same company often posts one role once per city with the same text. A posting whose text matches one already
 * read takes that reading instead of a model call; its own quotes and offices are still checked against it.
 */
async function reuseIdenticalReadings(): Promise<number> {
  const copied: (Row & { extraction: Extraction })[] = await sql`
    update postings p set extraction = s.extraction, extraction_hash = p.text_hash,
      extraction_model = s.extraction_model, extract_error = null
    from postings s
    where p.closed_on is null and p.skipped_reason is null and p.extraction_hash is distinct from p.text_hash
      and s.company_id = p.company_id and s.text_hash = p.text_hash and s.id <> p.id
      and s.extraction is not null and s.extraction_hash = s.text_hash and s.extract_error is null
    returning p.*, (select name from companies c where c.id = p.company_id) as company_name`;
  for (const r of copied) {
    await sql`
      update postings set verified_quotes = ${verifiedQuotes(r.extraction, toPosting(r))},
        offices = ${postingOffices(r.location, r.extraction.remote.office_cities, r.text)}
      where id = ${r.id}`;
  }
  return copied.length;
}

if (!opts['no-extract'] && hasKey) {
  let reused = await reuseIdenticalReadings();
  const pending: Row[] = await sql`
    select p.*, c.name as company_name from postings p join companies c on c.id = p.company_id
    where p.closed_on is null and p.skipped_reason is null and p.extraction_hash is distinct from p.text_hash
      -- Of postings with identical text at one company, read only the best placed (then the first); the rest reuse
      -- its reading below. A role posted in Singapore and San Francisco waits in line as the San Francisco one.
      and not exists (
        select 1 from postings q
        where q.company_id = p.company_id and q.text_hash = p.text_hash and q.id <> p.id
          and (coalesce(q.region_rank, 1), q.id) < (coalesce(p.region_rank, 1), p.id)
          and q.closed_on is null and q.skipped_reason is null)
    -- The cap goes to seeds, then roles that look like engineering (title and department, src/titles.ts), then the
    -- priority countries (PRIORITY_COUNTRIES), then roles whose same-titled sibling hasn't been read, then remote,
    -- then companies with the most engineering jobs open, then the newest. Order only: every posting is read eventually.
    order by (c.source = 'seed') desc,
      case p.role_function when 'engineering' then 0 when 'other' then 2 else 1 end,
      coalesce(p.region_rank, 1),
      exists (
        select 1 from postings q
        where q.company_id = p.company_id and lower(q.title) = lower(p.title) and q.id <> p.id
          and q.extraction is not null and q.closed_on is null),
      (coalesce(p.workplace, '') ~* '^\s*(on-?site|hybrid)\s*$') asc,
      c.engineering_jobs desc nulls last,
      p.first_seen desc
    limit ${maxExtract}`;
  console.log(`extracting ${pending.length} postings with ${MODEL}…`);
  let failed = 0;
  let outOfTime = 0;
  let accountError: unknown = null;
  let rateLimited = 0;
  /** Reads one posting and stores the reading with its verified quotes and offices. */
  const readOne = async (r: Row) => {
    const e = await extract(toPosting(r));
    await sql`
      update postings set extraction = ${e}, extraction_hash = ${r.text_hash},
        extraction_model = ${MODEL}, extract_error = null, verified_quotes = ${verifiedQuotes(e, toPosting(r))},
        offices = ${postingOffices(r.location, e.remote.office_cities, r.text)}
      where id = ${r.id}`;
  };
  /**
   * Permanent failures are marked as attempted so the same text isn't paid for again; anything else leaves
   * extraction_hash alone and the next run retries it. An account problem stops the rest of the run.
   */
  const recordFailure = async (r: Row, err: unknown) => {
    failed++;
    if (isAccountFailure(err)) accountError ??= err;
    if (isPermanentFailure(err)) {
      await sql`update postings set extract_error = ${String(err)}, extraction_hash = ${r.text_hash} where id = ${r.id}`;
    } else {
      await sql`update postings set extract_error = ${String(err)} where id = ${r.id}`;
    }
  };
  // At most EXTRACT_RPM starts in any 60 seconds, four in flight: a small batch runs at once, a long run waits only
  // when the window is full. If the provider still reports its per-minute limit, every start pauses for the wait it
  // states and that posting is tried once more.
  const pace = pacer(extractRpm);
  let pauseUntil = 0;
  await mapLimit(pending, 4, async (r) => {
    for (let attempt = 1; ; attempt++) {
      if (accountError) return; // every other posting would fail the same way
      // Checked before and after the waits: once time is up, the rest are skipped at once rather than each waiting.
      if (Date.now() > deadline) return void outOfTime++;
      if (pauseUntil > Date.now()) await Bun.sleep(pauseUntil - Date.now());
      await pace();
      if (Date.now() > deadline) return void outOfTime++;
      try {
        await readOne(r);
        return;
      } catch (err) {
        const wait = perMinuteLimitWaitMs(err);
        if (wait !== null && attempt === 1) {
          rateLimited++;
          pauseUntil = Math.max(pauseUntil, Date.now() + wait + 1000);
          continue;
        }
        await recordFailure(r, err);
        return;
      }
    }
  });
  if (rateLimited) console.log(`paused ${rateLimited} times for the provider's per-minute limit`);
  if (accountError) {
    console.warn(`Stopped reading: a problem with the model account or quota, not the postings. They'll be retried next run.\n  ${String(accountError)}`);
  } else if (failed) console.log(`${failed} extractions failed (see postings.extract_error)`);
  if (outOfTime) console.log(`${outOfTime} postings left for the next run: the --max-minutes budget ran out`);
  reused += await reuseIdenticalReadings();
  if (reused) console.log(`${reused} postings reused the reading of an identical posting, with no model call`);
}

const [{ count: onBoard }] = await sql`
  select count(*)::int as count from postings where closed_on is null and skipped_reason is null and extraction is not null`;
console.log(`${onBoard} open postings on the board`);

await sql.close();
