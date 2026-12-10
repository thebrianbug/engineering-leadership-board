import { defineConfig } from 'drizzle-kit';

// `bun run db:generate` writes a migration for any change to src/schema.ts; `bun run migrate` applies them.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema.ts',
  out: './db/migrations',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
});
