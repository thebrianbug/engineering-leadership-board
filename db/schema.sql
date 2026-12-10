-- Engineering Leadership Board. Apply with: bun run migrate

create table if not exists companies (
  id serial primary key,
  ats text not null check (ats in ('greenhouse', 'ashby', 'lever')),
  slug text not null,
  name text not null,
  source text not null,            -- 'lastround' (directory), 'seed' (hand-picked), 'discovery'
  active boolean not null default true,
  last_ok date,                    -- last day the board fetched without error
  last_checked date,               -- last day a run tried the board; runs check the longest unchecked first
  fail_count int not null default 0,
  unique (ats, slug)
);

create table if not exists postings (
  id text primary key,             -- ats:slug:vendor_job_id
  company_id int not null references companies (id),
  title text not null,
  location text not null,
  workplace text,
  url text not null,
  comp text,
  text text not null,
  text_hash text not null,
  posted_at timestamptz,
  first_seen date not null default current_date,
  last_seen date not null default current_date,
  closed_on date,
  skipped_reason text,             -- set when the free prefilter rules it out before the AI screen
  extraction jsonb,
  extraction_hash text,            -- text_hash the extraction was made from; differs when the posting changed
  extraction_model text,
  extract_error text,
  verified_quotes jsonb,           -- the extraction's quotes found in the posting text; the board screens with these
  offices jsonb                    -- [{name, lat, lon}] from the job board's location and the posting (src/geo.ts)
);

-- Screening moved to the board (2026-12-10): verdicts are no longer stored, and there is no email digest.
alter table postings add column if not exists verified_quotes jsonb;
alter table postings add column if not exists offices jsonb;
alter table companies add column if not exists last_checked date;
alter table postings drop column if exists verdict;
alter table postings drop column if exists reasons;
alter table postings drop column if exists score;
alter table postings drop column if exists screened_at;
alter table postings drop column if exists emailed_on;

create index if not exists postings_open on postings (closed_on) where closed_on is null;
create index if not exists postings_to_extract on postings (company_id)
  where closed_on is null and skipped_reason is null and extraction_hash is distinct from text_hash;
