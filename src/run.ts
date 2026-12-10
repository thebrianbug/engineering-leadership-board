/**
 * Daily run: fetch every watched board → keep leadership titles → store/diff → AI extraction for
 * new or changed postings → screen → email new passes and stretches.
 *
 * Flags:
 *   --companies=N    only the first N companies (seeds first); for trying it out
 *   --max-extract=N  cap AI calls this run (default 100), the cost brake
 *   --no-extract     fetch and store only
 *   --no-email       write the digest to out/ instead of sending
 *   --full-time-only fail contract, fractional, and part-time roles (otherwise they're only labeled)
 *   --org-size-max=SIZE  team | multi-team | org: anything bigger becomes a stretch (otherwise org size is only labeled)
 */
import { sql } from './db.ts';
import { renderDigest, sendDigest, type DigestItem } from './digest.ts';
import { extract, MODEL, type Extraction } from './extract.ts';
import { loadProfile, ORG_SIZES, type OrgSize, type Profile } from './profile.ts';
import { screen, type Reason } from './screen.ts';
import { BoardGoneError, fetchBoard, mapLimit } from './sources.ts';
import { sha256 } from './text.ts';
import { isLeadershipTitle, obviouslyNotRemote } from './titles.ts';
import type { Company, Posting } from './types.ts';

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}`))?.split('=')[1];
const flag = (name: string) => process.argv.includes(`--${name}`);

const companyLimit = arg('companies') ? Number(arg('companies')) : null;
const maxExtract = Number(arg('max-extract') ?? 100);
const today = new Date().toISOString().slice(0, 10);
const orgSizeArg = arg('org-size-max')?.replace(/-/g, '_');
if (orgSizeArg && !(orgSizeArg in ORG_SIZES)) {
  throw new Error(`--org-size-max must be one of: team, multi-team, org, large-org (got ${arg('org-size-max')})`);
}
const profile: Profile = {
  ...loadProfile(),
  ...(flag('full-time-only') && { fullTimeOnly: true }),
  ...(orgSizeArg && { orgSizeMax: orgSizeArg as OrgSize }),
};
// 1. Fetch
const companies = (
  (await sql`
    select id, ats, slug, name from companies where active
    order by (source = 'seed') desc, id`) as Company[]
).slice(0, companyLimit ?? undefined);
console.log(`fetching ${companies.length} boards…`);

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
  const rows = r.value
    .filter((p) => isLeadershipTitle(p.title))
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
      skipped_reason: obviouslyNotRemote(p.workplace) ? `workplace: ${p.workplace}` : null,
    }));
  kept += rows.length;
  if (rows.length) {
    await sql`
      insert into postings ${sql(rows)}
      on conflict (id) do update set
        title = excluded.title, location = excluded.location, workplace = excluded.workplace,
        url = excluded.url, comp = excluded.comp, text = excluded.text, text_hash = excluded.text_hash,
        skipped_reason = excluded.skipped_reason, last_seen = current_date, closed_on = null`;
  }
}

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
  extraction: Extraction | null;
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
});

if (!flag('no-extract')) {
  const pending: Row[] = await sql`
    select p.*, c.name as company_name from postings p join companies c on c.id = p.company_id
    where p.closed_on is null and p.skipped_reason is null and p.extraction_hash is distinct from p.text_hash
    order by (c.source = 'seed') desc, p.first_seen desc
    limit ${maxExtract}`;
  console.log(`extracting ${pending.length} postings with ${MODEL}…`);
  let failed = 0;
  await mapLimit(pending, 4, async (r) => {
    try {
      const e = await extract(toPosting(r));
      await sql`
        update postings set extraction = ${e}, extraction_hash = ${r.text_hash},
          extraction_model = ${MODEL}, extract_error = null
        where id = ${r.id}`;
    } catch (err) {
      failed++;
      // Mark as attempted so an unchanged posting isn't retried (and billed) every day.
      await sql`
        update postings set extract_error = ${String(err)}, extraction_hash = ${r.text_hash}
        where id = ${r.id}`;
    }
  });
  if (failed) console.log(`${failed} extractions failed (see postings.extract_error)`);
}

// 4. Screen every open extracted posting. Free and deterministic, so profile changes apply to everything.
const extracted: Row[] = await sql`
  select p.*, c.name as company_name from postings p join companies c on c.id = p.company_id
  where p.closed_on is null and p.extraction is not null`;
for (const r of extracted) {
  const s = screen(r.extraction!, toPosting(r), profile);
  await sql`
    update postings set verdict = ${s.verdict}, reasons = ${s.reasons}, score = ${s.score}, screened_at = now()
    where id = ${r.id}`;
}
console.log(`screened ${extracted.length}`);

// 5. Digest: passes and stretches not yet emailed
type Fresh = Row & { verdict: 'pass' | 'stretch'; reasons: Reason[]; score: number };
const fresh = (await sql`
  select p.*, c.name as company_name from postings p join companies c on c.id = p.company_id
  where p.closed_on is null and p.verdict in ('pass', 'stretch') and p.emailed_on is null
  order by p.score desc, p.first_seen desc`) as Fresh[];

if (fresh.length) {
  const items: DigestItem[] = fresh.map((r) => ({
    title: r.title,
    company: r.company_name,
    location: r.location,
    comp: r.comp,
    url: r.url,
    verdict: r.verdict,
    reasons: r.reasons,
    score: r.score,
  }));
  const { subject, html } = renderDigest(items, today);
  const sent = !flag('no-email') && (await sendDigest(subject, html));
  if (sent) {
    await sql`update postings set emailed_on = current_date where id in ${sql(fresh.map((r) => r.id))}`;
    console.log(`emailed: ${subject}`);
  } else {
    const path = `out/digest-${today}.html`;
    await Bun.write(path, html);
    console.log(`${subject}\nsaved to ${path} (not emailed)`);
  }
} else {
  console.log('nothing new to report');
}

await sql.close();
