import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
  DATABASE_URL: {
    description: 'Postgres connection string, shared with the pipeline through the repo root .env',
    // Optional: without it the board says how to set it up instead of failing to start.
    schema: (value) => value || undefined,
  },
  // Optional "Built by" credit in the footer, set on the host (e.g. Vercel) so the repo names no one.
  SITE_CREDIT_NAME: {
    description: 'Name for the footer credit',
    schema: (value) => value || undefined,
  },
  SITE_CREDIT_URL: {
    description: 'Link for the footer credit',
    schema: (value) => value || undefined,
  },
});
