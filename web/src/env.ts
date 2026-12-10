import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
  DATABASE_URL: {
    description: 'Postgres connection string, shared with the pipeline through the repo root .env',
    // Optional: without it the board says how to set it up instead of failing to start.
    schema: (value) => value || undefined,
  },
});
