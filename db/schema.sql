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
  open_jobs int,                   -- every job on the board at the last check, leadership or not
  engineering_jobs int,            -- of those, the ones that look like engineering (src/titles.ts); orders the model's queue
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
  department text,                 -- the job board's department and team, when given
  role_function text,              -- 'engineering', 'other', or 'unknown' from the title and department; orders the model's queue
  region_rank smallint,            -- 0 in a PRIORITY_COUNTRIES country, 1 unknown, 2 elsewhere; orders the model's queue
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
alter table companies add column if not exists open_jobs int;
alter table companies add column if not exists engineering_jobs int;
alter table postings add column if not exists department text;
alter table postings add column if not exists role_function text;
alter table postings add column if not exists region_rank smallint;
alter table postings drop column if exists verdict;
alter table postings drop column if exists reasons;
alter table postings drop column if exists score;
alter table postings drop column if exists screened_at;
alter table postings drop column if exists emailed_on;

create index if not exists postings_open on postings (closed_on) where closed_on is null;
create index if not exists postings_to_extract on postings (company_id)
  where closed_on is null and skipped_reason is null and extraction_hash is distinct from text_hash;

-- Supabase serves tables in the public schema through its Data API. Row level security with no policies shuts that
-- door; the pipeline and the board connect as the table owner, which RLS doesn't apply to. Harmless elsewhere.
alter table companies enable row level security;
alter table postings enable row level security;
