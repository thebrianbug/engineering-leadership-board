import { SQL } from 'bun';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not set (Supabase: Project Settings → Database → connection string). See .env.example');
}

export const sql = new SQL(process.env.DATABASE_URL);
