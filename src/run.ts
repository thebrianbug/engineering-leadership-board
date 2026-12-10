/**
 * Daily run: fetch every watched board → keep leadership titles → store/diff → AI extraction for
 * new or changed postings. Screening happens in the board, in each reader's browser.
 *
 * Flags:
 *   --batch=N        besides seeds and companies with open roles, check N more, longest unchecked first (default 500)
 *   --max-extract=N  cap AI calls this run (default 100), the cost brake
 *   --no-extract     fetch and store only
 *
 * EXTRA_TITLE_FAMILIES (comma-separated, optional) adds title phrases for the prefilter to keep.
 */
import { parseArgs } from 'node:util';
import { sql } from './db.ts';
import { API_KEY, extract, isAccountFailure, isPermanentFailure, MODEL } from './extract.ts';
import { postingOffices } from './geo.ts';
import { verifiedQuotes } from './match.ts';
import { BoardGoneError, fetchBoard, mapLimit } from './sources.ts';
import { sha256 } from './text.ts';
import { isLeadershipTitle, roleFunction } from './titles.ts';
import type { Company, Posting } from './types.ts';

const { values: opts } = parseArgs({
  options: {
    batch: { type: 'string', default: '500' },
    'max-extract': { type: 'string', default: '100' },
    'no-extract': { type: 'boolean', default: false },
  },
});
const extraTitleFamilies = (process.env.EXTRA_TITLE_FAMILIES ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const positiveInt = (name: string, v: string) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) throw new Error(`--${name} must be a whole number (got ${v})`);
  return n;
};
const batchSize = positiveInt('batch', opts.batch);
const maxExtract = positiveInt('max-extract', opts['max-extract']);

// 1. Fetch. Every run checks the seeds and every company with open leadership roles (so changes and closings are
// caught), plus a batch of the others, longest unchecked first: repeated runs sweep the directory a batch at a time.
const watched = (await sql`
  select id, ats, slug, name from companies c
  where active and (source = 'seed' or exists (select 1 from postings p where p.company_id = c.id and p.closed_on is null))
  order by (source = 'seed') desc, id`) as Company[];
const batch = (await sql`
  select id, ats, slug, name from companies c
  where active and source <> 'seed' and not exists (select 1 from postings p where p.company_id = c.id and p.closed_on is null)
  order by last_checked nulls first, id
  limit ${batchSize}`) as Company[];
const companies = [...watched, ...batch];
const [{ unchecked }] = await sql`select count(*)::int as unchecked from companies where active and last_checked is null`;
console.log(`fetching ${companies.length} boards (${watched.length} watched, a batch of ${batch.length}; ${unchecked} never checked)…`);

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
      skipped_reason: null,
    }));
  kept += rows.length;
  if (rows.length) {
    await sql`
      insert into postings ${sql(rows)}
      on conflict (id) do update set
        title = excluded.title, location = excluded.location, workplace = excluded.workplace,
        url = excluded.url, comp = excluded.comp, text = excluded.text, text_hash = excluded.text_hash,
        department = excluded.department, role_function = excluded.role_function,
        skipped_reason = excluded.skipped_reason, last_seen = current_date, closed_on = null`;
  }
}

if (companies.length) await sql`update companies set last_checked = current_date where id in ${sql(companies.map((c) => c.id))}`;
if (okIds.length) await sql`update companies set last_ok = current_date, fail_count = 0 where id in ${sql(okIds)}`;
if (goneIds.length) {
  await sql`update companies set fail_count = fail_count + 1 where id in ${sql(goneIds)}`;
  await sql`update companies set active = false where fail_count >= 3`;
}

// 2. Close postings missing from a board that fetched fine today
const closed = await sql`
  update postings set closed_on = current_date
  where closed_on is null and last_seen < current_date
    and company_id in (select id from companies where last_ok = current_date)`;
console.log(`boards ok ${okIds.length}, gone ${goneIds.length}, errors ${errors}; leadership postings seen ${kept}; closed ${closed.count}`);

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

if (!opts['no-extract'] && hasKey) {
  const pending: Row[] = await sql`
    select p.*, c.name as company_name from postings p join companies c on c.id = p.company_id
    where p.closed_on is null and p.skipped_reason is null and p.extraction_hash is distinct from p.text_hash
    -- The cap goes first to seeds, then to roles that look like engineering (department and title, src/titles.ts),
    -- then remote roles, then companies with the most engineering jobs open, then the newest. Order only: every
    -- posting is read eventually.
    order by (c.source = 'seed') desc,
      case p.role_function when 'engineering' then 0 when 'other' then 2 else 1 end,
      (coalesce(p.workplace, '') ~* '^\s*(on-?site|hybrid)\s*$') asc,
      c.engineering_jobs desc nulls last,
      p.first_seen desc
    limit ${maxExtract}`;
  console.log(`extracting ${pending.length} postings with ${MODEL}…`);
  let failed = 0;
  let accountError: unknown = null;
  // Two at a time: free tiers limit requests per minute, and the SDK backs off and retries on a 429.
  await mapLimit(pending, 2, async (r) => {
    if (accountError) return; // every other posting would fail the same way
    try {
      const e = await extract(toPosting(r));
      await sql`
        update postings set extraction = ${e}, extraction_hash = ${r.text_hash},
          extraction_model = ${MODEL}, extract_error = null, verified_quotes = ${verifiedQuotes(e, toPosting(r))},
          offices = ${postingOffices(r.location, e.remote.office_cities, r.text)}
        where id = ${r.id}`;
    } catch (err) {
      failed++;
      if (isAccountFailure(err)) accountError ??= err;
      // Permanent failures are marked as attempted so the same text isn't paid for again; anything else leaves
      // extraction_hash alone and the next run retries it.
      if (isPermanentFailure(err)) {
        await sql`update postings set extract_error = ${String(err)}, extraction_hash = ${r.text_hash} where id = ${r.id}`;
      } else {
        await sql`update postings set extract_error = ${String(err)} where id = ${r.id}`;
      }
    }
  });
  if (accountError) {
    console.warn(`Stopped reading: a problem with the model account or quota, not the postings. They'll be retried next run.\n  ${String(accountError)}`);
  } else if (failed) console.log(`${failed} extractions failed (see postings.extract_error)`);
}

const [{ count: onBoard }] = await sql`
  select count(*)::int as count from postings where closed_on is null and extraction is not null`;
console.log(`${onBoard} open postings on the board`);

await sql.close();
