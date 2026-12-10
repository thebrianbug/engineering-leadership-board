import { SITE_CREDIT_NAME as name, SITE_CREDIT_URL as url } from '$app/env/private';
import { loadBoard } from '#lib/server/board.js';
import { db } from '#lib/server/db.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ setHeaders }) => {
  // Who runs this copy of the board, from the host's settings rather than the code, so the repo names no one.
  const credit = name && url ? { name, url } : null;
  const sql = db();
  if (!sql) return { configured: false as const, credit };
  // The data changes at most every 30 minutes; a CDN copy for 10 minutes keeps visits off the database.
  setHeaders({ 'cache-control': 'public, max-age=0, s-maxage=600, stale-while-revalidate=3600' });
  return { configured: true as const, credit, ...(await loadBoard(sql)) };
};
