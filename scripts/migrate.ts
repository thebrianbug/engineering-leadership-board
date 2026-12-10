/**
 * Applies the migrations in db/migrations/ that this database hasn't had yet (Drizzle keeps the history in its own
 * table). Safe to run on every deploy and every CI run. After changing src/schema.ts, `bun run db:generate` first.
 */
import { drizzle } from 'drizzle-orm/bun-sql';
import { migrate } from 'drizzle-orm/bun-sql/migrator';
import { sql } from '../src/db.ts';

// A database made by the hand-written schema.sql used before 2026-12-10 has the tables but no migration history,
// and the first migration would fail on "already exists". Say what to do instead of failing obscurely.
const [state] = await sql`
  select to_regclass('public.companies') is not null as has_tables,
    exists (select 1 from information_schema.tables where table_schema = 'drizzle') as has_history`;
if (state.has_tables && !state.has_history) {
  console.error(
    [
      'This database has the tables but no migration history: it was set up before migrations moved to Drizzle.',
      'Either copy its data into a freshly migrated database (the README, "Running it in GitHub Actions", step 5),',
      'or, for a local database you can rebuild: docker compose down -v && docker compose up -d && bun run migrate',
    ].join('\n'),
  );
  await sql.close();
  process.exit(1);
}

await migrate(drizzle({ client: sql }), { migrationsFolder: new URL('../db/migrations', import.meta.url).pathname });
console.log('migrations applied');
await sql.close();
