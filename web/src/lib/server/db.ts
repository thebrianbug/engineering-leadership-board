import { DATABASE_URL } from '$app/env/private';
import postgres from 'postgres';

// The pipeline uses Bun's SQL; the site uses postgres.js so it runs on any Node host too.
// prepare: false keeps it working through Supabase's transaction pooler.
let client: postgres.Sql | null = null;

export function db(): postgres.Sql | null {
  if (!DATABASE_URL) return null;
  client ??= postgres(DATABASE_URL, { prepare: false, max: 3 });
  return client;
}
