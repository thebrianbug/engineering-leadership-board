/**
 * The database schema. Drizzle generates migrations from this file into db/migrations/ (`bun run db:generate`), and
 * `bun run migrate` applies the ones a database hasn't had yet. Column keys match the database's names, so the raw
 * SQL queries in src/run.ts and the board read rows with the same fields these types describe.
 * Pipeline only: the board doesn't import this file.
 */
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  smallint,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';
import type { Office } from './geo.ts';

// Row level security with no policies: Supabase serves tables in the public schema through its Data API, and this
// shuts that door. The pipeline and the board connect as the table owner, which RLS doesn't apply to.

export const companies = pgTable.withRLS(
  'companies',
  {
    id: serial().primaryKey(),
    ats: text().notNull(),
    slug: text().notNull(),
    name: text().notNull(),
    /** 'lastround' (directory), 'seed' (hand-picked), 'discovery'. */
    source: text().notNull(),
    active: boolean().notNull().default(true),
    /** Last day the board fetched without error. */
    last_ok: date({ mode: 'string' }),
    /** Last day a run tried the board; runs check the longest unchecked first. */
    last_checked: date({ mode: 'string' }),
    fail_count: integer().notNull().default(0),
    /** Every job on the board at the last check, leadership or not. */
    open_jobs: integer(),
    /** Of those, the ones that look like engineering (src/titles.ts); orders the model's queue. */
    engineering_jobs: integer(),
  },
  (t) => [
    check('companies_ats_check', sql`${t.ats} in ('greenhouse', 'ashby', 'lever')`),
    unique('companies_ats_slug_key').on(t.ats, t.slug),
  ],
);

export const postings = pgTable.withRLS(
  'postings',
  {
    /** ats:slug:vendor_job_id */
    id: text().primaryKey(),
    company_id: integer().notNull(),
    title: text().notNull(),
    location: text().notNull(),
    workplace: text(),
    url: text().notNull(),
    comp: text(),
    text: text().notNull(),
    text_hash: text().notNull(),
    posted_at: timestamp({ withTimezone: true, mode: 'string' }),
    /** The job board's department and team, when given. */
    department: text(),
    /** 'engineering', 'other', or 'unknown' from the title and department; orders the model's queue. */
    role_function: text(),
    /** 0 in a PRIORITY_COUNTRIES country, 1 unknown, 2 elsewhere; orders the model's queue. */
    region_rank: smallint(),
    first_seen: date({ mode: 'string' }).notNull().default(sql`current_date`),
    last_seen: date({ mode: 'string' }).notNull().default(sql`current_date`),
    closed_on: date({ mode: 'string' }),
    /** Set when the free title prefilter rules the posting out, so the model never reads it. */
    skipped_reason: text(),
    extraction: jsonb(),
    /** The text_hash the extraction was made from; differs when the posting changed. */
    extraction_hash: text(),
    extraction_model: text(),
    extract_error: text(),
    /** The extraction's quotes found in the posting text; the board screens with these. */
    verified_quotes: jsonb().$type<string[]>(),
    /** From the job board's location and the cities the posting names (src/geo.ts). */
    offices: jsonb().$type<Office[]>(),
    /** ISO codes of the countries the job board's location names (src/geo.ts); empty when it names none ("Remote"). */
    location_countries: jsonb().$type<string[]>(),
  },
  (t) => [
    foreignKey({ name: 'postings_company_id_fkey', columns: [t.company_id], foreignColumns: [companies.id] }),
    index('postings_open').on(t.closed_on).where(sql`${t.closed_on} is null`),
    index('postings_to_extract')
      .on(t.company_id)
      .where(sql`${t.closed_on} is null and ${t.skipped_reason} is null and ${t.extraction_hash} is distinct from ${t.text_hash}`),
  ],
);
